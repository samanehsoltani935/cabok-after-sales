import { writeFile, mkdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

function directory() {
  const folder = path.resolve(process.env.UPLOAD_DIR || ".cabok-private", "attachments");
  const relative = path.relative(path.resolve("public"), folder);
  if (!relative.startsWith(".." + path.sep) && !path.isAbsolute(relative)) {
    throw new Error("Private upload directory required");
  }
  return folder;
}

export async function saveUploadedFile(file: File) {
  const name = randomUUID();
  await mkdir(directory(), { recursive: true });
  await writeFile(path.join(directory(), name), Buffer.from(await file.arrayBuffer()), { flag: "wx" });
  return { fileName: file.name, fileUrl: "/uploads/attachments/" + name,
    fileType: file.type || "application/octet-stream" };
}

export async function readAttachment(name: string) {
  if (!/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(name)) throw new Error("Invalid name");
  try {
    return await readFile(path.join(directory(), name));
  } catch {
    // Older uploads remain in place. The route checks ownership before reading.
    return readFile(path.resolve("public/uploads/attachments", name));
  }
}
