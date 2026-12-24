/**
 * The folder above `path`, for both Windows (`C:\Users\me`) and Unix
 * (`/home/me`) paths. Returns `path` unchanged when it is already a root.
 */
export function parentFolderPath(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '');
  const separatorIndex = Math.max(
    trimmed.lastIndexOf('\\'),
    trimmed.lastIndexOf('/')
  );
  if (separatorIndex < 0) return path;

  const parent = trimmed.slice(0, separatorIndex);
  if (parent === '') return '/';
  // "C:" alone is not a usable folder on Windows; "C:\" is the drive root.
  if (/^[A-Za-z]:$/.test(parent)) return `${parent}\\`;
  return parent;
}
