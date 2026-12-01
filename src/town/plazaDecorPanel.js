import './plazaDecorPanel.css';

export function createDecorPanel() {
  const dialog = document.createElement('dialog');
  dialog.className = 'plaza-decor-dialog';
  dialog.setAttribute('aria-labelledby', 'plaza-decor-title');
  const title = document.createElement('h2');
  title.id = 'plaza-decor-title';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const confirm = document.createElement('button');
  confirm.type = 'button';
  confirm.textContent = '使用 1 枚装饰章';
  const close = document.createElement('button');
  close.textContent = '先逛逛';
  close.addEventListener('click', () => dialog.close());
  dialog.append(title, status, confirm, close);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  return {
    open(label, badges, place) {
      title.textContent = label;
      status.textContent = badges ? `可用街区装饰章 ${badges} 枚。建成后会永久保留。` : '连续三日有两组居民生活水准达到 8，即可获得装饰章。';
      confirm.disabled = !badges;
      confirm.onclick = async () => {
        confirm.disabled = true;
        status.textContent = '正在准备摆件…';
        try {
          if (await place()) dialog.close();
          else status.textContent = '当前没有足够的装饰章，或这处已建成。';
        } catch (error) {
          status.textContent = '摆件暂时未能载入，请稍后重试。';
          confirm.disabled = false;
          console.error('[Decor model]', error);
        }
      };
      if (!dialog.open) dialog.showModal();
    },
    close: () => dialog.close(),
    isOpen: () => dialog.open,
  };
}
