import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ImagePlus, Trash2, UploadCloud } from "lucide-react";

// JPEG family (incl. JFIF) and PNG. Browsers report .jfif inconsistently (image/jpeg, image/pjpeg
// or an empty type), so the extension is checked and the file's own bytes decide what it really is.
const EXTENSIONS = [".jpg", ".jpeg", ".jfif", ".jpe", ".pjpeg", ".pjp", ".png"];
const EXT = new RegExp(`(${EXTENSIONS.map((e) => `\\${e}`).join("|")})$`, "i");
const ACCEPT_ATTR = [...EXTENSIONS, "image/jpeg", "image/pjpeg", "image/png"].join(",");
export const SUPPORTED_FORMATS_LABEL = "JPG, JPEG, JFIF or PNG";

/** Reads the file signature: JPEG/JFIF starts FF D8 FF, PNG starts 89 50 4E 47. */
async function sniffImage(file) {
  const b = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  return null;
}

/**
 * Drag-and-drop photo picker with previews, validation and per-file progress.
 * value: [{ id, file, url, progress, status }]  — status: "uploading" | "done"
 * In mock mode progress is simulated locally; with the backend, pass real progress via onUpload.
 */
export function ImageUpload({ value, onChange, multiple = true, maxFiles = 6, maxSizeMB = 10, onError, compact = false }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  // Latest list of files. Updates are applied here first, then reported via onChange, so concurrent
  // upload timers never overwrite each other's progress.
  const valueRef = useRef(value);
  valueRef.current = value;
  const timers = useRef(new Set());

  const commit = (next) => {
    valueRef.current = next;
    onChange(next);
  };

  // Stop timers on unmount. Preview URLs are NOT revoked here: the parent still owns the photos and the
  // uploader can be re-mounted (e.g. while designs generate); URLs are revoked when a photo is removed.
  useEffect(
    () => () => {
      timers.current.forEach(clearInterval);
    },
    [],
  );

  const addFiles = async (fileList) => {
    const incoming = Array.from(fileList || []);
    const errors = [];
    const accepted = [];
    for (const file of incoming) {
      if (!EXT.test(file.name)) {
        errors.push(`${file.name}: only ${SUPPORTED_FORMATS_LABEL} images are supported.`);
        continue;
      }
      if (file.size > maxSizeMB * 1024 * 1024) {
        errors.push(`${file.name}: must be ${maxSizeMB} MB or smaller.`);
        continue;
      }
      const realType = await sniffImage(file);
      if (!realType) {
        errors.push(`${file.name}: the file is not a valid JPEG/JFIF or PNG image.`);
        continue;
      }
      // Normalise the MIME type (e.g. .jfif reported as "" or image/pjpeg) so previews and uploads work.
      accepted.push(file.type === realType ? file : new File([file], file.name, { type: realType, lastModified: file.lastModified }));
    }
    const room = multiple ? maxFiles - valueRef.current.length : 1;
    if (accepted.length > room) errors.push(`You can upload up to ${maxFiles} photo${maxFiles > 1 ? "s" : ""}.`);
    const items = accepted.slice(0, Math.max(room, 0)).map((file) => ({ id: Math.random().toString(36).slice(2), file, url: URL.createObjectURL(file), progress: 0, status: "uploading" }));
    if (errors.length) onError?.(errors.join(" "));
    if (!items.length) return;
    const current = valueRef.current;
    if (!multiple) current.forEach((f) => URL.revokeObjectURL(f.url));
    commit(multiple ? [...current, ...items] : items);
    items.forEach((item) => simulateUpload(item.id));
  };

  const simulateUpload = (id) => {
    let progress = 0;
    const timer = setInterval(() => {
      const stop = () => (clearInterval(timer), timers.current.delete(timer));
      if (!valueRef.current.some((f) => f.id === id)) return stop(); // removed while uploading
      progress = Math.min(100, progress + 12 + Math.random() * 18);
      commit(valueRef.current.map((f) => (f.id === id ? { ...f, progress, status: progress >= 100 ? "done" : "uploading" } : f)));
      if (progress >= 100) stop();
    }, 180);
    timers.current.add(timer);
  };

  const remove = (id) => {
    const target = valueRef.current.find((f) => f.id === id);
    if (target) URL.revokeObjectURL(target.url);
    commit(valueRef.current.filter((f) => f.id !== id));
  };

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition ${compact ? "px-4 py-6" : "px-6 py-10"} ${
          dragging ? "border-forest bg-sage-light/60" : "border-sage/70 bg-sage-lighter/60 hover:border-forest/50 hover:bg-sage-light/40"
        }`}
      >
        <span className="grid size-12 place-items-center rounded-2xl bg-white text-forest shadow-sm">
          <UploadCloud className="size-6" />
        </span>
        <p className="mt-3 text-sm font-semibold text-forest">
          Drop {multiple ? "images" : "an image"} here or <span className="text-gold underline underline-offset-2">browse files</span>
        </p>
        <p className="mt-1 text-xs text-muted">{SUPPORTED_FORMATS_LABEL} · up to {maxSizeMB} MB{multiple ? ` · max ${maxFiles} photos` : ""}</p>
        <input ref={input} type="file" accept={ACCEPT_ATTR} multiple={multiple} className="hidden" onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
      </div>

      {value.length > 0 && (
        <ul className={`mt-4 grid gap-3 ${multiple ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1"}`}>
          {value.map((f) => (
            <li key={f.id} className="group relative overflow-hidden rounded-2xl border border-line bg-white">
              <img src={f.url} alt={f.file.name} className={`w-full object-cover ${multiple ? "aspect-[4/3]" : "aspect-[16/9]"}`} />
              <div className="flex items-center gap-2 px-3 py-2">
                {f.status === "done" ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <ImagePlus className="size-4 shrink-0 text-muted" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{f.file.name}</p>
                  {f.status === "uploading" ? (
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-beige-dark" role="progressbar" aria-valuenow={Math.round(f.progress)} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full rounded-full bg-forest transition-all" style={{ width: `${f.progress}%` }} />
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted">{f.file.size < 1024 * 1024 ? `${Math.max(1, Math.round(f.file.size / 1024))} KB` : `${(f.file.size / 1024 / 1024).toFixed(1)} MB`} · uploaded</p>
                  )}
                </div>
                <button type="button" onClick={() => remove(f.id)} className="rounded-lg p-1.5 text-muted hover:bg-danger-light hover:text-danger" aria-label={`Remove ${f.file.name}`}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
