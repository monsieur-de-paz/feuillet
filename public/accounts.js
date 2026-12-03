document.querySelectorAll('[data-copy]').forEach((button) => {
  const field = document.getElementById(button.dataset.copy);
  const status = button.closest('.access-secret').querySelector('[data-copy-status]');
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      status.textContent = 'Copié. Ce secret s’affiche une seule fois.';
    } catch {
      field.focus();
      field.select();
      status.textContent = 'Le secret est sélectionné. Copie-le avec ton clavier.';
    }
  });
});
document.querySelector('[data-revoke]')?.addEventListener('submit', (event) => {
  if (!window.confirm('Révoquer cet accès et déconnecter ce compte ?')) event.preventDefault();
});
