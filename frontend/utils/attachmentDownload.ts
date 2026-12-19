import { logError } from './errorHandler';
import Config from '@/config/config';
const apiServer = Config.apiServer;

/**
 * Fetches an attachment's contents by id, whether it belongs to a test case
 * or to a test case within a run.
 */
async function fetchAttachmentBlob(jwt: string, attachmentId: number): Promise<Blob> {
  const fetchOptions = {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  };

  const url = `${apiServer}/attachments/download/${attachmentId}`;
  const response = await fetch(url, fetchOptions);
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }
  return response.blob();
}

async function fetchDownloadAttachment(jwt: string, attachmentId: number, downloadFileName: string) {
  try {
    const blob = await fetchAttachmentBlob(jwt, attachmentId);
    const downloadUrl = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (error: unknown) {
    logError('Error downloading attachment', error);
    throw error;
  }
}

export { fetchAttachmentBlob, fetchDownloadAttachment };
