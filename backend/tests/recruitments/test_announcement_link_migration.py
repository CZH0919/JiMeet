"""公告与招聘旧关联的双向转换和冲突保护。"""
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

from apps.core import clock
from tests.base import TxTestCase
from tests.factories import make_user


class AnnouncementLinkMigrationTest(TxTestCase):
    before = [("announcements", "0003_submission_claim_id"), ("recruitments", "0005_retention")]

    def test_conflicts_preserve_sources_and_unique_links_round_trip(self):
        latest = MigrationExecutor(connection).loader.graph.leaf_nodes()

        def migrate(nodes):
            MigrationExecutor(connection).migrate(nodes)

        self.addCleanup(migrate, latest)
        migrate(self.before)
        old = MigrationExecutor(connection).loader.project_state(self.before).apps
        Job = old.get_model("recruitments", "Recruitment")
        Notice = old.get_model("announcements", "Announcement")
        user = make_user()
        fields = dict(publisher_id=user.pk, title="招聘", description="说明", type="competition",
                      max_headcount=2, deadline=clock.now())
        job, other = Job.objects.create(**fields), Job.objects.create(**fields)
        notice = dict(author_id=user.pk, title="公告", content="正文", time_kind="event", event_at=clock.now())
        first = Notice.objects.create(**notice, recruitment_id=job.pk)
        second = Notice.objects.create(**notice, recruitment_id=job.pk, deleted_at=clock.now())
        try:
            with self.assertRaisesRegex(RuntimeError, f"{first.pk}, {second.pk}"):
                migrate(latest)
            self.assertEqual(Notice.objects.filter(recruitment_id=job.pk).count(), 2)
        finally:
            Notice.objects.filter(pk=second.pk).update(recruitment_id=other.pk)
        migrate(latest)
        from apps.recruitments.models import Recruitment
        self.assertEqual(dict(Recruitment.objects.values_list("pk", "announcement_id")),
                         {job.pk: first.pk, other.pk: second.pk})
        Recruitment.objects.filter(pk=other.pk).update(announcement_id=first.pk)
        try:
            with self.assertRaisesRegex(RuntimeError, "关联归属冲突"):
                migrate(self.before)
            self.assertEqual(Recruitment.objects.filter(announcement_id=first.pk).count(), 2)
        finally:
            Recruitment.objects.filter(pk=other.pk).update(announcement_id=second.pk)
        migrate(self.before)
        self.assertEqual(dict(Notice.objects.values_list("pk", "recruitment_id")),
                         {first.pk: job.pk, second.pk: other.pk})
