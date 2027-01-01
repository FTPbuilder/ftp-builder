"use strict";
// FTP Builder · musique d'une activité : un lien collé (titre, album, playlist) devient le lecteur officiel du service.
// L'adresse du lecteur est reconstruite à partir des identifiants reconnus : jamais le texte collé tel quel.
const Music = (() => {
  const T = { track:'Titre', song:'Titre', album:'Album', playlist:'Playlist', episode:'Épisode', show:'Podcast', artist:'Artiste', video:'Vidéo', set:'Playlist' };
  const out = (app, t, open, src, h) => ({ app, t, open, src, h, label: `${T[t]} ${app}` });
  const SHORT = /(spotify\.link|spoti\.fi|link\.deezer\.com|deezer\.page\.link|on\.soundcloud\.com)/i;
  function parse(txt){
    const s = String(txt || '').trim(), u = (s.match(/https?:\/\/[^\s<>"']+/) || [s])[0]; let m;
    if (m = u.match(/^(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(track|album|playlist|episode|show|artist)[/:]([A-Za-z0-9]{8,40})/i)) { const t = m[1].toLowerCase(), p = `${t}/${m[2]}`; return out('Spotify', t, `https://open.spotify.com/${p}`, `https://open.spotify.com/embed/${p}?theme=0`, t === 'track' || t === 'episode' ? 152 : 352); }
    if (m = u.match(/^https?:\/\/(?:embed\.)?music\.apple\.com\/([a-z]{2})\/(album|playlist|song)\/(?:([\w%.~-]+)\/)?((?:pl\.)?[\w.-]+)(?:\?(?:[^#]*&)?i=(\d+))?/i)) { const t = m[5] ? 'song' : m[2].toLowerCase(), p = `${m[1]}/${m[2]}/${m[3] ? m[3] + '/' : ''}${m[4]}${m[5] ? '?i=' + m[5] : ''}`; return out('Apple Music', t, `https://music.apple.com/${p}`, `https://embed.music.apple.com/${p}${m[5] ? '&' : '?'}theme=dark`, t === 'song' ? 175 : 450); }
    if (m = u.match(/^https?:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?(track|album|playlist)\/(\d+)/i)) { const t = m[1].toLowerCase(); return out('Deezer', t, `https://www.deezer.com/${t}/${m[2]}`, `https://widget.deezer.com/widget/dark/${t}/${m[2]}`, t === 'track' ? 150 : 300); }
    if (/^https?:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be)\//i.test(u)) { const l = u.match(/[?&]list=([\w-]{10,60})/), v = u.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})(?![\w-])/);
      if (v) return out('YouTube', 'video', `https://www.youtube.com/watch?v=${v[1]}`, `https://www.youtube-nocookie.com/embed/${v[1]}?playsinline=1`, 210);
      if (l) return out('YouTube', 'playlist', `https://www.youtube.com/playlist?list=${l[1]}`, `https://www.youtube-nocookie.com/embed/videoseries?list=${l[1]}&playsinline=1`, 210); }
    if (m = u.match(/^https?:\/\/(?:www\.|m\.)?soundcloud\.com\/([\w-]+)\/(sets\/)?([\w-]+)/i)) { const o = `https://soundcloud.com/${m[1]}/${m[2] || ''}${m[3]}`; return out('SoundCloud', m[2] ? 'set' : 'track', o, `https://w.soundcloud.com/player/?url=${encodeURIComponent(o)}&visual=false`, m[2] ? 300 : 166); }
    return null;
  }
  const why = txt => SHORT.test(txt) ? 'Ce lien est raccourci : ouvre-le dans Safari, puis copie l\'adresse complète' : 'Lien non reconnu. Colle un lien Spotify, Apple Music, Deezer, YouTube ou SoundCloud';
  const player = m => `<iframe class="pmus" src="${esc(m.src)}" height="${m.h}" title="Lecteur ${esc(m.app)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; clipboard-write; fullscreen"></iframe>`;
  return { parse, why, player };
})();
