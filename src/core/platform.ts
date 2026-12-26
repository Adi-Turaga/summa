export const native = () => "__TAURI_INTERNALS__" in window;
export async function confirmAction(message: string) {
  if (!native()) return window.confirm(message);
  return (await import("@tauri-apps/plugin-dialog")).confirm(message, {
    title: "Summa",
    kind: "warning",
  });
}
export function notify(message: string) {
  window.dispatchEvent(new CustomEvent("summa:notice", { detail: message }));
}
export async function pickProgress(): Promise<string | null> {
  if (native()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      filters: [{ name: "Summa progress", extensions: ["json"] }],
    });
    if (!path) return null;
    return (await import("@tauri-apps/plugin-fs")).readTextFile(path);
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      try {
        resolve(input.files?.[0] ? await input.files[0].text() : null);
      } catch (e) {
        reject(e);
      }
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
