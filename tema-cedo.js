// Tema: claro é o padrão em todos os apps (pedido do dono, 06/10/2026). Reset ÚNICO: quem tinha
  // 'dark' salvo volta para o claro uma vez; depois disso o botão de alternar do painel é respeitado.
  (function(){var t='light';try{if(localStorage.getItem('clicheart-theme-v')!=='2'){localStorage.setItem('clicheart-theme','light');localStorage.setItem('clicheart-theme-v','2');}t=localStorage.getItem('clicheart-theme')||'light';}catch(e){}document.documentElement.setAttribute('data-theme',t);})();
