/** Whether this device has lost its connection, said before somebody presses. */
import { useSyncExternalStore } from "react";

const listen = (tell: () => void) => {
  window.addEventListener("online", tell);
  window.addEventListener("offline", tell);
  return () => {
    window.removeEventListener("online", tell);
    window.removeEventListener("offline", tell);
  };
};
export const useOffline = (): boolean => useSyncExternalStore(listen, () => navigator.onLine === false, () => false);
