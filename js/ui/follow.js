export const FOLLOW_URL = "https://x.com/i/lists/2129624635427729555";
export const FOLLOW_NAME = "Follow the GTA 6 Field Guide list on X";

export function followLink() {
  return `<a class="follow-link" href="${FOLLOW_URL}" target="_blank" rel="noopener noreferrer">${FOLLOW_NAME}</a>`;
}
