// Estilos del catálogo nacional: fondo blanco para que las fotos de producto (casi todas
// con fondo blanco) se vean limpias. El menú y el pie de la tienda siguen en negro.
// Se cargan una vez en app/tienda/nacional/layout.tsx.

export const ESTILOS_NACIONAL = `
.nx { background: #FFFFFF; color: #141414; min-height: 70vh; }
.nx-wrap { max-width: 1280px; margin: 0 auto; padding: 24px 20px 120px; box-sizing: border-box; }

.nx-migas { font-size: 13px; color: #8A8A8A; margin: 0 0 14px; display: flex; flex-wrap: wrap; gap: 6px; }
.nx-migas a { color: #5F5F5F; text-decoration: none; }
.nx-migas a:hover { color: #141414; text-decoration: underline; }

.nx-hero { background: linear-gradient(180deg, #F6F4EF 0%, #FFFFFF 100%); border-bottom: 1px solid #EEECE7; }
.nx-hero-in { max-width: 1280px; margin: 0 auto; padding: 24px 20px 28px; box-sizing: border-box; }
.nx-eyebrow { font-family: var(--font-barlow-condensed, system-ui); font-size: 12px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: #C8102E; margin: 0 0 8px; }
.nx-h1 { font-family: var(--font-barlow-condensed, system-ui); font-weight: 800; font-size: clamp(34px, 5vw, 56px); line-height: 1.02; letter-spacing: -1px; margin: 0 0 12px; color: #111111; }
.nx-lead { font-size: 16px; line-height: 1.6; color: #4A4A4A; max-width: 740px; margin: 0; }
.nx-lead strong { color: #141414; }

.nx-confianza { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 22px 0 0; }
@media (min-width: 900px) { .nx-confianza { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.nx-sello { display: flex; gap: 10px; align-items: flex-start; background: #FFFFFF; border: 1px solid #ECEAE5; border-radius: 14px; padding: 12px 14px; }
.nx-sello-ico { font-size: 20px; line-height: 1.1; }
.nx-sello b { display: block; font-size: 13.5px; color: #141414; }
.nx-sello span { display: block; font-size: 12.5px; color: #6B6B6B; margin-top: 2px; line-height: 1.4; }
.nx-aviso { margin: 14px 0 0; font-size: 14px; line-height: 1.5; color: #4A4A4A; background: #FFF8EC; border: 1px solid #F3E1BD; border-radius: 12px; padding: 10px 14px; }
.nx-aviso a { color: #C8102E; font-weight: 600; }

.nx-filtros { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 14px; }
.nx-input { box-sizing: border-box; min-width: 0; max-width: 100%; background: #FFFFFF; border: 1px solid #D9D6CF; border-radius: 12px; color: #141414; padding: 12px 14px; font-size: 15px; outline: none; color-scheme: light; font-family: inherit; }
.nx-input::placeholder { color: #8A8A8A; }
.nx-input:focus { border-color: #141414; box-shadow: 0 0 0 3px rgba(20, 20, 20, 0.08); }
.nx-check { display: flex; align-items: center; gap: 8px; font-size: 14px; color: #333333; cursor: pointer; }
.nx-check input { width: 18px; height: 18px; accent-color: #15803D; }

.nx-letras { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 14px; }
.nx-letra { flex: 0 0 auto; min-width: 30px; height: 32px; padding: 0 6px; border-radius: 8px; border: 1px solid #E1DED7; background: #FFFFFF; color: #333333; font-size: 12.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
.nx-letra:hover:not(:disabled) { border-color: #141414; }
.nx-letra[aria-pressed="true"] { background: #141414; border-color: #141414; color: #FFFFFF; }
.nx-letra:disabled { opacity: 0.35; cursor: default; }
.nx-conteo { font-size: 13px; color: #6B6B6B; margin: 0 0 14px; }

.nx-grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 640px) { .nx-grid { gap: 16px; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); } }
.nx-card { background: #FFFFFF; border: 1px solid #ECEAE5; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; min-width: 0; transition: box-shadow 0.2s, transform 0.2s, border-color 0.2s; }
.nx-card:hover { box-shadow: 0 12px 30px rgba(0, 0, 0, 0.07); border-color: #E1DED7; transform: translateY(-2px); }
.nx-card-foto { aspect-ratio: 1 / 1; background: #FFFFFF; position: relative; border-bottom: 1px solid #F2F0EB; }
.nx-foto { all: unset; box-sizing: border-box; cursor: zoom-in; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.nx-foto:focus-visible { outline: 2px solid #141414; outline-offset: -2px; }
.nx-foto img { width: 100%; height: 100%; object-fit: contain; padding: 10px; box-sizing: border-box; }
.nx-inicial { font-family: var(--font-barlow-condensed, system-ui); font-weight: 800; font-size: 64px; color: #E7E4DD; }
.nx-badge { position: absolute; border-radius: 999px; padding: 3px 8px; font-size: 10px; font-weight: 700; line-height: 1.3; pointer-events: none; }
.nx-badge-gratis { top: 8px; left: 8px; right: 44px; width: fit-content; background: #ECFDF3; color: #15803D; border: 1px solid #BBF7D0; }
.nx-badge-combo { bottom: 8px; right: 8px; background: #EA580C; color: #FFFFFF; }
.nx-badge-pocas { bottom: 8px; left: 8px; background: #FFF7E6; color: #B45309; border: 1px solid #FCD9A5; }
.nx-lupa { position: absolute; top: 8px; right: 8px; width: 28px; height: 28px; border-radius: 50%; background: rgba(255, 255, 255, 0.92); border: 1px solid #E7E5E0; display: flex; align-items: center; justify-content: center; font-size: 12px; pointer-events: none; }
.nx-card-info { padding: 12px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.nx-marca { font-size: 10.5px; color: #8A8A8A; letter-spacing: 0.08em; text-transform: uppercase; overflow-wrap: anywhere; }
.nx-nombre { font-size: 13px; font-weight: 600; color: #1A1A1A; line-height: 1.35; margin: 0; overflow-wrap: anywhere; }
.nx-nombre a { color: inherit; text-decoration: none; }
.nx-nombre a:hover { text-decoration: underline; }
.nx-precio { margin: auto 0 0; font-size: 18px; font-weight: 800; color: #111111; }
.nx-btn { border: none; border-radius: 12px; padding: 11px 8px; font-size: 13.5px; font-weight: 700; cursor: pointer; background: #141414; color: #FFFFFF; font-family: inherit; transition: background 0.15s; }
.nx-btn:hover { background: #000000; }
.nx-btn[data-en-carrito="true"] { background: #15803D; }
.nx-btn:disabled { background: #E7E5E0; color: #8A8A8A; cursor: default; }
.nx-btn-grande { width: 100%; padding: 15px; font-size: 15px; font-weight: 800; }
.nx-btn-borde { background: #FFFFFF; color: #141414; border: 1px solid #D9D6CF; }
.nx-btn-borde:hover { background: #F6F4EF; }

.nx-paginas { display: flex; justify-content: center; align-items: center; gap: 8px; margin-top: 28px; flex-wrap: wrap; }

.nx-barra { position: fixed; left: 16px; right: 16px; bottom: 84px; z-index: 40; max-width: 720px; margin: 0 auto; background: #141414; color: #FFFFFF; border-radius: 16px; padding: 12px 16px; display: flex; align-items: center; gap: 12px; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25); }
.nx-barra a { background: #16A34A; color: #FFFFFF; border-radius: 12px; padding: 12px 18px; font-size: 14px; font-weight: 800; text-decoration: none; white-space: nowrap; }

.nx-modal-fondo { position: fixed; inset: 0; z-index: 10000; background: rgba(15, 15, 15, 0.55); display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; }
.nx-modal { position: relative; box-sizing: border-box; width: 100%; max-width: 600px; max-height: 100%; display: flex; flex-direction: column; background: #FFFFFF; color: #141414; border-radius: 18px; overflow: hidden; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.3); }
.nx-cerrar { position: absolute; top: 10px; right: 10px; width: 40px; height: 40px; border-radius: 50%; border: 1px solid #E1DED7; background: #FFFFFF; color: #141414; font-size: 18px; cursor: pointer; z-index: 1; }
.nx-opcion { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; cursor: pointer; border: 1px solid #E7E5E0; background: #FFFFFF; }
.nx-opcion[data-activo="true"] { border-color: #15803D; background: #F0FDF4; }

.nx-seccion { margin-top: 64px; }
.nx-h2 { font-family: var(--font-barlow-condensed, system-ui); font-weight: 800; font-size: clamp(26px, 3.4vw, 38px); letter-spacing: -0.5px; margin: 0 0 18px; color: #111111; }
.nx-pasos { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; grid-template-columns: 1fr; }
@media (min-width: 800px) { .nx-pasos { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.nx-paso { background: #F6F4EF; border-radius: 16px; padding: 18px; }
.nx-paso-num { width: 32px; height: 32px; border-radius: 50%; background: #141414; color: #FFFFFF; display: flex; align-items: center; justify-content: center; font-weight: 800; margin-bottom: 10px; }
.nx-paso h3 { margin: 0 0 6px; font-size: 16px; color: #141414; }
.nx-paso p { margin: 0; font-size: 14px; line-height: 1.55; color: #4A4A4A; }
.nx-faq { border-top: 1px solid #ECEAE5; }
.nx-faq details { border-bottom: 1px solid #ECEAE5; padding: 16px 0; }
.nx-faq summary { cursor: pointer; font-weight: 700; font-size: 15.5px; color: #141414; list-style: none; display: flex; justify-content: space-between; gap: 12px; }
.nx-faq summary::-webkit-details-marker { display: none; }
.nx-faq summary::after { content: '+'; font-size: 20px; line-height: 1; color: #8A8A8A; }
.nx-faq details[open] summary::after { content: '−'; }
.nx-faq p { margin: 10px 0 0; color: #4A4A4A; line-height: 1.65; font-size: 14.5px; max-width: 820px; }
.nx-redes { margin-top: 14px; background: #FFFFFF; border: 1px solid #ECEAE5; border-left: 4px solid #C8102E; border-radius: 14px; padding: 14px 16px; display: flex; flex-wrap: wrap; gap: 12px 18px; align-items: center; justify-content: space-between; }
.nx-redes-texto b { display: block; font-size: 15px; color: #141414; }
.nx-redes-texto span { display: block; font-size: 13px; color: #6B6B6B; margin-top: 3px; line-height: 1.45; max-width: 520px; }
.nx-redes-botones { display: flex; flex-wrap: wrap; gap: 8px; }
.nx-red { display: inline-flex; align-items: center; gap: 7px; padding: 9px 14px; border-radius: 10px; font-size: 14px; font-weight: 700; color: #FFFFFF; text-decoration: none; transition: transform 0.15s, opacity 0.15s; }
.nx-red:hover { transform: translateY(-1px); opacity: 0.92; }
.nx-red:focus-visible { outline: 3px solid #141414; outline-offset: 2px; }
.nx-red-ig { background: linear-gradient(45deg, #C13584, #833AB4 60%, #405DE6); }
.nx-red-fb { background: #1877F2; }
.nx-red-tt { background: #000000; }
.nx-red-mapa { background: #141414; }
.nx-redes-compacto { margin-top: 18px; padding: 12px 14px; }
.nx-redes-compacto .nx-red { padding: 8px 12px; font-size: 13px; }
.nx-contacto { margin-top: 48px; background: #141414; color: #FFFFFF; border-radius: 20px; padding: 24px; display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
.nx-contacto p { margin: 4px 0 0; color: rgba(255, 255, 255, 0.75); font-size: 14px; line-height: 1.5; }
.nx-contacto strong { font-size: 18px; }
.nx-wa { background: #16A34A; color: #FFFFFF; border-radius: 12px; padding: 13px 20px; font-weight: 800; text-decoration: none; white-space: nowrap; }

.nx-tarjeta { background: #FFFFFF; border: 1px solid #ECEAE5; border-radius: 18px; padding: 20px; box-sizing: border-box; }
.nx-h-tarjeta { font-family: var(--font-barlow-condensed, system-ui); font-weight: 800; color: #111111; margin: 0 0 16px; font-size: 22px; }
.nx-campo { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: #5F5F5F; font-weight: 600; }
.nx-error { color: #B91C1C; font-weight: 500; }

.nx-ficha { display: grid; gap: 24px; grid-template-columns: 1fr; align-items: start; }
@media (min-width: 860px) { .nx-ficha { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 48px; } }
.nx-ficha-foto { background: #FFFFFF; border: 1px solid #ECEAE5; border-radius: 20px; aspect-ratio: 1 / 1; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.nx-ficha-foto img { width: 100%; height: 100%; object-fit: contain; padding: 20px; box-sizing: border-box; }
.nx-ficha-h1 { font-size: clamp(22px, 3vw, 32px); line-height: 1.2; margin: 6px 0 0; color: #111111; font-weight: 800; letter-spacing: -0.3px; }
.nx-ficha-precio { font-size: 32px; font-weight: 800; margin: 16px 0 4px; color: #111111; }
.nx-ficha-lista { list-style: none; padding: 0; margin: 20px 0 0; display: flex; flex-direction: column; gap: 10px; font-size: 14px; color: #4A4A4A; line-height: 1.5; }
.nx-ficha-lista li { display: flex; gap: 10px; }

.nx-combos { margin: 0 0 28px; padding: 18px 0 6px; border-bottom: 1px solid #F2F0EB; }
.nx-combos-cab { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 8px 16px; margin-bottom: 12px; }
.nx-combos-h2 { font-size: 22px; font-weight: 800; margin: 0; color: #141414; }
.nx-combos-sub { font-size: 13.5px; color: #6B6B6B; margin: 4px 0 0; }
.nx-combos-todos { font-size: 14px; font-weight: 700; color: #C2410C; text-decoration: none; white-space: nowrap; }
.nx-combos-todos:hover { text-decoration: underline; }
.nx-carrusel { position: relative; }
.nx-combos-fila { list-style: none; margin: 0; padding: 4px 2px 12px; display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none; -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain; }
.nx-combos-fila::-webkit-scrollbar { display: none; }
.nx-combo { flex: 0 0 168px; scroll-snap-align: start; }
.nx-flecha { position: absolute; top: 38%; transform: translateY(-50%); z-index: 2; width: 44px; height: 44px; border-radius: 50%; border: 1px solid #FDBA74; background: rgba(255, 255, 255, 0.96); color: #C2410C; font-size: 30px; line-height: 1; font-weight: 700; cursor: pointer; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.15); display: flex; align-items: center; justify-content: center; padding: 0 0 4px; transition: opacity 0.15s, background 0.15s; }
.nx-flecha:hover:not(:disabled) { background: #FFF7ED; }
.nx-flecha:disabled { opacity: 0; pointer-events: none; }
.nx-flecha-izq { left: -6px; }
.nx-flecha-der { right: -6px; }
@media (min-width: 640px) { .nx-combo { flex-basis: 200px; } }
.nx-combo-link { display: flex; flex-direction: column; gap: 5px; height: 100%; padding: 0 0 10px; background: #FFFFFF; border: 2px solid #FDBA74; border-radius: 16px; overflow: hidden; text-decoration: none; color: inherit; transition: box-shadow 0.2s, transform 0.2s; box-sizing: border-box; }
.nx-combo-link:hover, .nx-combo-link:focus-visible { box-shadow: 0 8px 22px rgba(194, 65, 12, 0.18); transform: translateY(-2px); }
.nx-combo-link > .nx-marca, .nx-combo-nombre, .nx-combo-precio { padding: 0 10px; }
.nx-combo-foto { position: relative; aspect-ratio: 1 / 1; display: block; border-bottom: 1px solid #F2F0EB; }
.nx-combo-foto img { width: 100%; height: 100%; object-fit: contain; padding: 8px; box-sizing: border-box; }
.nx-combo-envio { position: absolute; top: 8px; left: 8px; border-radius: 999px; padding: 3px 9px; font-size: 11px; font-weight: 800; background: #EA580C; color: #FFFFFF; }
.nx-combo-nombre { font-size: 12.5px; font-weight: 600; line-height: 1.35; color: #1A1A1A; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.nx-combo-precio { margin-top: auto; font-size: 17px; font-weight: 800; color: #111111; }
.nx-ficha-lista b { color: #141414; }
`
