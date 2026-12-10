import { useEffect, useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/features/useAuth';
import { fileSizeLabel, validateAvatarFile } from '@/domain/validation';
import { Avatar } from '@/components/account/Avatar';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/stores/toast';

type Busy = 'upload' | 'remove' | null;

/** 个人头像设置：上传/整体替换、删除恢复默认，选图后即时预览 */
export function AvatarDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, uploadAvatar, removeAvatar } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setError(null);
      setBusy(null);
    }
  }, [open]);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const reset = () => {
    setFile(null);
    setError(null);
  };

  const close = () => {
    if (busy) return;
    reset();
    onClose();
  };

  const chooseFile = (next: File | null) => {
    if (!next) return;
    const validation = validateAvatarFile(next);
    setError(validation);
    setFile(validation ? null : next);
  };

  const submit = async () => {
    if (!file || busy) return;
    setBusy('upload');
    try {
      await uploadAvatar(file);
      reset();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '头像上传失败');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!user?.avatar || busy) return;
    setBusy('remove');
    try {
      await removeAvatar();
      reset();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '头像删除失败');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={open}
      title="个人头像"
      description="支持 JPG、PNG、WebP，不超过 2 MB；上传后立即替换当前头像。"
      onClose={close}
      width="max-w-md"
      footer={
        <>
          {user?.avatar && (
            <Button
              variant="danger-outline"
              className="mr-auto"
              onClick={() => void remove()}
              loading={busy === 'remove'}
              disabled={!!busy}
            >
              <Trash2 size={14} /> 删除头像
            </Button>
          )}
          <Button variant="secondary" onClick={close} disabled={!!busy}>
            取消
          </Button>
          <Button onClick={() => void submit()} loading={busy === 'upload'} disabled={!file || !!busy}>
            保存头像
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        {preview ? (
          <img
            src={preview}
            alt="头像预览"
            className="h-28 w-28 rounded-full border border-line object-cover"
          />
        ) : (
          <Avatar uid={user?.id} name={user?.name ?? ''} avatar={user?.avatar} size="xl" />
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            chooseFile(e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />
        <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={!!busy}>
          <Upload size={14} /> 选择图片
        </Button>

        {file && !error && (
          <p className="text-xs text-ink2">
            {file.name} · {fileSizeLabel(file.size)}
          </p>
        )}
        {error && <p className="text-xs leading-relaxed text-danger">{error}</p>}
        <p className="text-center text-xs leading-relaxed text-muted">
          未上传头像时显示昵称首字；删除后恢复默认展示。
        </p>
      </div>
    </Modal>
  );
}
