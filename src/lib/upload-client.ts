/**
 * Browser side of an upload: adds `file` to `fd` either as the file itself
 * (local disk mode) or, on Supabase, uploads it straight to Storage and adds
 * a `<field>Ticket` entry instead, so the request to our server stays tiny.
 */
export async function attachUpload(
  fd: FormData,
  field: string,
  file: File,
  studentAssignmentId: string,
  purpose: "submission" | "feedback"
): Promise<void> {
  const res = await fetch(
    `/api/student-assignments/${studentAssignmentId}/upload-url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose,
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
      }),
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Không thể chuẩn bị tải tệp.");

  if (json.mode !== "direct") {
    fd.append(field, file);
    return;
  }

  const put = await fetch(json.signedUrl, {
    method: "PUT",
    headers: { "Content-Type": json.contentType, "x-upsert": "false" },
    body: file,
  });
  if (!put.ok) {
    throw new Error("Tải tệp lên kho lưu trữ thất bại — kiểm tra mạng rồi thử lại.");
  }
  fd.append(`${field}Ticket`, json.ticket);
}
