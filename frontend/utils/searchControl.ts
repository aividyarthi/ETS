import Config from '@/config/config';
import type { SearchResult } from '@/types/search';

export async function fetchSearch(jwt: string, text: string): Promise<SearchResult> {
  const response = await fetch(`${Config.apiServer}/search?${new URLSearchParams({ q: text })}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
  });
  if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
  return response.json();
}
