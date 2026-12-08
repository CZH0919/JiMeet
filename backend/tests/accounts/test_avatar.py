"""用户头像上传、替换、删除与读取测试，用例对应 Plan/user_avatar_upload_requirements.md AT-A 矩阵。"""
import tempfile
from datetime import timedelta
from pathlib import Path
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts import services
from apps.accounts.models import User
from apps.core import clock
from apps.core.errors import ErrorCode
from tests.base import TxTestCase
from tests.factories import make_user

ME_AVATAR_URL = "/api/v1/me/avatar"
ME_URL = "/api/v1/me"

SIGNATURES = {
    "jpeg": bytes.fromhex("FF D8 FF E0"),
    "png": bytes.fromhex("89504E470D0A1A0A"),
    "webp": b"RIFF\x00\x00\x00\x00WEBP",
}
CONTENT_TYPES = {"jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
EXTENSIONS = {"jpeg": "jpg", "png": "png", "webp": "webp"}


def image_file(kind="png", name=None, size=64, content_type=None):
    """构造最小合法头像文件；size 为总字节数。"""
    head = SIGNATURES[kind]
    return SimpleUploadedFile(
        name or f"avatar.{EXTENSIONS[kind]}",
        head + b"x" * (max(size, len(head)) - len(head)),
        content_type=content_type or CONTENT_TYPES[kind],
    )


class AvatarUploadTest(TxTestCase):
    def setUp(self):
        super().setUp()
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        override = override_settings(AVATAR_FILE_ROOT=self.root)
        override.enable(); self.addCleanup(override.disable)
        self.user = make_user()
        self.other = make_user()
        self.client.force_authenticate(user=self.user)

    def stored_files(self):
        return [p for p in self.root.rglob("*") if p.is_file()]

    def upload(self, upload, user=None):
        client = self.client if user is None else APIClient()
        if user is not None:
            client.force_authenticate(user=user)
        return client.post(ME_AVATAR_URL, {"avatar": upload}, format="multipart")

    def download(self, uid, user="self"):
        client = APIClient()
        who = self.user if user == "self" else user
        if who is not None:
            client.force_authenticate(user=who)
        return client.get(f"/api/v1/avatars/{uid}")

    def test_upload_all_supported_types_and_roundtrip(self):
        """AT-A-01：JPEG/PNG/WebP 上传成功，元数据正确，下载字节一致。"""
        for kind in ("jpeg", "png", "webp"):
            with self.subTest(kind=kind):
                content = SIGNATURES[kind] + b"payload" * 6
                upload = SimpleUploadedFile(
                    f"my avatar.{EXTENSIONS[kind]}", content, content_type=CONTENT_TYPES[kind],
                )
                response = self.upload(upload)
                self.assertEqual(response.status_code, 200)
                avatar = response.data["data"]["avatar"]
                self.assertEqual(avatar["type"], kind)
                self.assertEqual(avatar["size"], len(content))
                self.assertIsNotNone(avatar["updated_at"])
                body = b"".join(self.download(self.user.uid).streaming_content)
                self.assertEqual(body, content)
        self.user.refresh_from_db()
        self.assertTrue(self.user.avatar_file.startswith("avatars/"))

    def test_replace_cleans_old_file_and_updates_metadata(self):
        """AT-A-02：再次上传整体替换，旧文件清理，读取返回新图。"""
        self.upload(image_file("png", size=100))
        self.user.refresh_from_db()
        old_path = self.user.avatar_file
        old_updated = self.user.avatar_updated_at
        self.assertEqual(len(self.stored_files()), 1)

        with self.freeze_at(clock.now() + timedelta(minutes=5)):
            response = self.upload(image_file("jpeg", size=80))
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.avatar_type, "jpeg")
        self.assertEqual(self.user.avatar_size, 80)
        self.assertGreater(self.user.avatar_updated_at, old_updated)
        self.assertEqual(len(self.stored_files()), 1)
        self.assertFalse((self.root / old_path).exists())
        body = b"".join(self.download(self.user.uid).streaming_content)
        self.assertTrue(body.startswith(bytes.fromhex("FF D8 FF")))

    def test_delete_idempotent_and_download_404(self):
        """AT-A-03：删除清空头像并删文件；再次删除幂等；读取 404。"""
        self.upload(image_file("png"))
        response = self.client.delete(ME_AVATAR_URL, {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["data"]["avatar"])
        self.assertEqual(self.stored_files(), [])
        again = self.client.delete(ME_AVATAR_URL, {}, format="json")
        self.assertEqual(again.status_code, 200)
        self.assertIsNone(again.data["data"]["avatar"])
        self.assertEqual(self.download(self.user.uid).status_code, 404)

    def test_invalid_files_are_rejected_without_side_effects(self):
        """AT-A-04：空文件、超限、伪造特征、不支持格式、非法 multipart 均拒绝且无残留。"""
        self.upload(image_file("png", size=64))
        self.user.refresh_from_db()
        kept = self.user.avatar_file
        cases = [
            (SimpleUploadedFile("empty.png", b"", content_type="image/png"), "INVALID_AVATAR_FILE", "size"),
            (SimpleUploadedFile("big.png", SIGNATURES["png"] + b"x" * 2097152, content_type="image/png"), "INVALID_AVATAR_FILE", "size"),
            (SimpleUploadedFile("fake.png", b"not an image at all", content_type="image/png"), "INVALID_AVATAR_FILE", "signature"),
            (image_file("jpeg", name="lied.png"), "INVALID_AVATAR_FILE", "signature"),
            (SimpleUploadedFile("pic.gif", b"GIF89a" + b"x" * 32, content_type="image/gif"), "INVALID_AVATAR_FILE", "type"),
            (SimpleUploadedFile("doc.pdf", b"%PDF-1.7" + b"x" * 32, content_type="application/pdf"), "INVALID_AVATAR_FILE", "type"),
        ]
        for upload, code, reason in cases:
            with self.subTest(name=upload.name):
                response = self.upload(upload)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data["code"], code)
                self.assertEqual(response.data["data"]["details"]["reason"], reason)
        # 非法 multipart：缺文件、未知字段、多文件
        missing = self.client.post(ME_AVATAR_URL, {"note": "x"}, format="multipart")
        self.assertEqual(missing.status_code, 400)
        extra = self.client.post(ME_AVATAR_URL, {"avatar": image_file("png"), "extra": "x"}, format="multipart")
        self.assertEqual(extra.status_code, 400)
        duplicated = self.client.post(ME_AVATAR_URL, {"avatar": [image_file("png"), image_file("jpeg")]}, format="multipart")
        self.assertEqual(duplicated.status_code, 400)
        # 非 multipart 上传为 415
        wrong_media = self.client.post(ME_AVATAR_URL, {}, format="json")
        self.assertEqual(wrong_media.status_code, 415)
        # 原头像不变，无残留新文件
        self.user.refresh_from_db()
        self.assertEqual(self.user.avatar_file, kept)
        self.assertEqual(len(self.stored_files()), 1)
        self.assertTrue(b"".join(self.download(self.user.uid).streaming_content)
                        .startswith(SIGNATURES["png"]))

    def test_size_boundary_exact_two_mib_accepted(self):
        """2 MiB 整数边界通过，超出一字节拒绝。"""
        ok_upload = SimpleUploadedFile(
            "edge.png", SIGNATURES["png"] + b"x" * (2097152 - len(SIGNATURES["png"])),
            content_type="image/png",
        )
        self.assertEqual(self.upload(ok_upload).status_code, 200)
        over = SimpleUploadedFile(
            "over.png", SIGNATURES["png"] + b"x" * (2097153 - len(SIGNATURES["png"])),
            content_type="image/png",
        )
        response = self.upload(over)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["data"]["details"]["reason"], "size")

    def test_upload_failure_keeps_original_and_cleans_partial(self):
        """AT-A-05/10：写盘失败保留原头像；替换事务失败回滚并清理新文件。"""
        self.upload(image_file("png", size=64))
        self.user.refresh_from_db()
        kept = self.user.avatar_file

        with mock.patch("apps.files.storage.os.open", side_effect=OSError("disk full")):
            response = self.upload(image_file("jpeg"))
        self.assertEqual(response.status_code, 500)
        self.user.refresh_from_db()
        self.assertEqual(self.user.avatar_file, kept)
        self.assertEqual(len(self.stored_files()), 1)

        with mock.patch.object(User, "save", side_effect=RuntimeError("db down")):
            response = self.upload(image_file("webp"))
        self.assertEqual(response.status_code, 500)
        self.user.refresh_from_db()
        self.assertEqual((self.user.avatar_file, self.user.avatar_type), (kept, "png"))
        self.assertEqual(len(self.stored_files()), 1)

    def test_requires_login(self):
        """AT-A-06：未登录上传、删除、读取均 401。"""
        anonymous = APIClient()
        self.assertEqual(
            anonymous.post(ME_AVATAR_URL, {"avatar": image_file("png")}, format="multipart").status_code, 401,
        )
        self.assertEqual(anonymous.delete(ME_AVATAR_URL, {}, format="json").status_code, 401)
        self.assertEqual(anonymous.get(f"/api/v1/avatars/{self.user.uid}").status_code, 401)

    def test_download_missing_user_or_avatar_returns_404(self):
        """AT-A-07：不存在的 uid 或未上传头像 404。"""
        self.assertEqual(self.download("f" * 32).status_code, 404)
        self.assertEqual(self.download(self.other.uid).status_code, 404)

    def test_download_rejects_tampered_storage_path(self):
        """存储路径越界按 404 处理，不泄露文件。"""
        self.upload(image_file("png"))
        User.objects.filter(pk=self.user.pk).update(avatar_file="../../etc/passwd")
        self.assertEqual(self.download(self.user.uid).status_code, 404)

    def test_admin_has_no_extra_avatar_write_rights(self):
        """AT-A-08：管理员操作只作用于本人头像；他人头像仅读。"""
        self.upload(image_file("png", size=64), user=self.user)
        admin = make_user(is_admin=True)
        # 管理员上传自己的头像不影响他人
        self.upload(image_file("jpeg"), user=admin)
        self.user.refresh_from_db()
        self.assertEqual(self.user.avatar_type, "png")
        # 管理员“删除”走本人入口，只清自己
        admin_client = APIClient()
        admin_client.force_authenticate(user=admin)
        admin_client.delete(ME_AVATAR_URL, {}, format="json")
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.avatar_file)
        # 任意登录用户可读他人头像
        body = b"".join(self.download(self.user.uid, user=admin).streaming_content)
        self.assertTrue(body.startswith(SIGNATURES["png"]))

    def test_concurrent_replace_leaves_single_file(self):
        """并发替换仅保留最终头像，不残留孤儿旧文件（行锁内重读旧路径）。"""
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier

        from django.db import close_old_connections, connections

        self.upload(image_file("png", size=64))
        self.user.refresh_from_db()
        self.assertEqual(len(self.stored_files()), 1)

        gate = Barrier(2)

        def replace(kind):
            close_old_connections()
            try:
                gate.wait(timeout=10)
                services.replace_avatar(User.objects.get(pk=self.user.pk), image_file(kind))
                return kind
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(replace, kind) for kind in ("jpeg", "webp")]
            self.assertEqual(sorted(f.result(timeout=20) for f in futures), ["jpeg", "webp"])

        self.user.refresh_from_db()
        files = self.stored_files()
        self.assertEqual(len(files), 1)
        self.assertEqual(files[0].name, Path(self.user.avatar_file).name)
        self.assertIn(self.user.avatar_type, ("jpeg", "webp"))

    def test_profile_surfaces_avatar_metadata_only(self):
        """AT-A-09：本人资料含 avatar 元数据；不泄露存储路径；未上传为 null。"""
        profile = self.client.get(ME_URL).data["data"]
        self.assertIsNone(profile["avatar"])
        self.upload(image_file("png", size=64))
        profile = self.client.get(ME_URL).data["data"]
        self.assertEqual(
            set(profile["avatar"]), {"type", "size", "updated_at"},
        )
        self.assertNotIn("path", profile["avatar"])
        self.assertNotIn("file", profile["avatar"])

    def test_db_constraints_guard_avatar_fields(self):
        """表级约束：非法格式与超限大小拒绝，字段一致性强制。"""
        self.upload(image_file("png"))
        self.user.refresh_from_db()
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.filter(pk=self.user.pk).update(avatar_type="gif")
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.filter(pk=self.user.pk).update(avatar_size=2097153)
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.filter(pk=self.user.pk).update(avatar_type=None, avatar_size=None)


class AvatarStorageTest(TxTestCase):
    def setUp(self):
        super().setUp()
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        override = override_settings(AVATAR_FILE_ROOT=self.root)
        override.enable(); self.addCleanup(override.disable)

    def test_save_and_discard_roundtrip(self):
        from apps.files.storage import discard_avatar, save_avatar

        stored = save_avatar(image_file("webp", size=128))
        self.assertEqual((stored.type, stored.size), ("webp", 128))
        self.assertTrue((self.root / stored.path).exists())
        self.assertTrue(discard_avatar(stored.path))
        self.assertTrue(discard_avatar(stored.path))
        self.assertEqual(self.stored(), [])

    def test_checked_path_rejects_escapes(self):
        from apps.files.storage import _checked_avatar_path

        for path in ("../secret", "/etc/passwd", "resumes/x.pdf", "avatars"):
            with self.subTest(path=path):
                with self.assertRaises(PermissionError):
                    _checked_avatar_path(path)

    def stored(self):
        return [p for p in self.root.rglob("*") if p.is_file()]
