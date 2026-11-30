export function createLazyPanel(load, onError) {
  let panel;
  let loading;
  let pending = false;
  let ticket = 0;
  const ready = () => loading ??= load().then((loaded) => (panel = loaded)).catch((error) => {
    loading = undefined;
    throw error;
  });

  return {
    async open(...args) {
      const current = ++ticket;
      pending = true;
      try {
        const loaded = await ready();
        if (current === ticket) loaded.open(...args);
      } catch (error) {
        if (current === ticket) onError(error);
      } finally {
        if (current === ticket) pending = false;
      }
    },
    close() {
      ticket++;
      pending = false;
      panel?.close();
    },
    isOpen: () => pending || Boolean(panel?.isOpen()),
    update: (...args) => panel?.update?.(...args),
    capture4K: () => panel?.capture4K?.(),
  };
}
