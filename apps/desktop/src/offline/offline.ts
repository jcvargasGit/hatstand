const given = new URLSearchParams(location.search);
const server = given.get('server') ?? '';
const address = document.getElementById('server');
const again = document.getElementById('again');
if (address) address.textContent = server;
if (again instanceof HTMLAnchorElement) again.href = given.get('address') ?? `${server}/`;
