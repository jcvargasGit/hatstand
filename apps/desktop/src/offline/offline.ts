const server = new URLSearchParams(location.search).get('server') ?? '';
const address = document.getElementById('server');
const again = document.getElementById('again');
if (address) address.textContent = server;
if (again instanceof HTMLAnchorElement) again.href = `${server}/`;
