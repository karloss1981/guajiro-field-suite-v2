// ============================================================================
// VOICE NOTE TOOLS — Piloto 9001 (Carlos, 2026-12-10/11)
// Herramientas del técnico para UN trabajo:
//   1) Nota de voz: graba con MediaRecorder y la adjunta al trabajo
//      (Storage bucket `job-photos`, ruta voice-notes/<tech>/<job>/ y fila en
//      `job_photos` con photo_type='voice_note', que NO cuenta como foto
//      before/after en los contadores de la tarjeta).
//   2) Voz a texto: Web Speech API en español (webkitSpeechRecognition),
//      texto EDITABLE; al aplicarlo queda como nota del trabajo (job_note),
//      que se guarda en el registro al cerrar el trabajo.
//   3) Compartir por WhatsApp: navigator.share con ARCHIVOS (fotos del
//      trabajo + la nota de voz) cuando el navegador lo soporta; si no,
//      enlace wa.me con el texto.
// Se monta SOLO para el técnico piloto (ver config/pilot.ts).
// ============================================================================
import { useEffect, useRef, useState } from 'react';
import { sb } from '../../../config/supabase';

type Props = {
  job: any;
  techId: string | number;
  lang?: string;
  photos?: any[];
  onUseText?: (text: string) => void;
};

const boxStyle: any = {
  marginTop: 10, background: '#0a1428', border: '1px solid #9d5fff55', borderRadius: 10, padding: 10,
};
const btnStyle: any = {
  borderRadius: 8, padding: '8px 11px', cursor: 'pointer', fontSize: 11, fontWeight: 700,
  fontFamily: "'Barlow',sans-serif",
};

export function VoiceNoteTools({ job, techId, lang, photos, onUseText }: Props) {
  const es = (lang || 'es') === 'es';
  const [msg, setMsg] = useState('');
  // Grabación
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [attached, setAttached] = useState(false);
  const recorderRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const chunksRef = useRef<any[]>([]);
  const timerRef = useRef<any>(null);
  // Dictado
  const [dictating, setDictating] = useState(false);
  const [transcript, setTranscript] = useState('');
  const recognitionRef = useRef<any>(null);
  const finalBaseRef = useRef('');
  // Compartir
  const [sharing, setSharing] = useState(false);

  const flash = (m: string) => { setMsg(m); window.setTimeout(() => setMsg(''), 4500); };

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    try { streamRef.current?.getTracks?.().forEach((t: any) => t.stop()); } catch { /* noop */ }
    try { recognitionRef.current?.stop?.(); } catch { /* noop */ }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 1) Grabación de nota de voz ────────────────────────────────────────────
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (e: any) => { if (e.data && e.data.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setAudioBlob(blob);
        setAttached(false);
        setAudioUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(blob); });
        try { stream.getTracks().forEach((t) => t.stop()); } catch { /* noop */ }
        if (timerRef.current) window.clearInterval(timerRef.current);
        setRecording(false);
      };
      recorder.start();
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
      setRecording(true);
    } catch {
      flash(es ? 'No se pudo abrir el micrófono. Revisa el permiso del navegador.' : 'Could not open the microphone. Check the browser permission.');
    }
  };

  const stopRecording = () => { try { recorderRef.current?.stop(); } catch { /* noop */ } };

  const attachAudio = async () => {
    if (!audioBlob) return;
    setAttaching(true);
    try {
      const ext = audioBlob.type.includes('mp4') ? 'm4a' : audioBlob.type.includes('ogg') ? 'ogg' : 'webm';
      const path = `voice-notes/${techId}/${job.job_id || job.id}/${Date.now()}.${ext}`;
      const { error: upError } = await sb.storage.from('job-photos').upload(path, audioBlob, {
        upsert: true, contentType: audioBlob.type || 'audio/webm',
      });
      if (upError) throw upError;
      const { data: pub } = sb.storage.from('job-photos').getPublicUrl(path);
      const { error: insError } = await sb.from('job_photos').insert({
        route_id: job.id,
        tech_id: String(techId),
        job_id: String(job.job_id || ''),
        photo_type: 'voice_note',
        photo_url: pub.publicUrl,
        thumb_url: pub.publicUrl,
      });
      if (insError) throw insError;
      setAttached(true);
      flash(es ? '🎙️ Nota de voz adjunta al trabajo.' : '🎙️ Voice note attached to the job.');
    } catch (e: any) {
      flash((es ? 'Error al adjuntar: ' : 'Attach error: ') + (e?.message || e));
    }
    setAttaching(false);
  };

  // ── 2) Voz a texto (Web Speech API, español) ───────────────────────────────
  const toggleDictation = () => {
    const w: any = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      flash(es ? 'Este navegador no soporta dictado por voz.' : 'This browser does not support voice dictation.');
      return;
    }
    if (dictating) { try { recognitionRef.current?.stop(); } catch { /* noop */ } return; }
    const rec = new SR();
    recognitionRef.current = rec;
    rec.lang = 'es-US';
    rec.continuous = true;
    rec.interimResults = true;
    finalBaseRef.current = transcript ? transcript.replace(/\s+$/, '') + ' ' : '';
    rec.onresult = (ev: any) => {
      let finalText = '';
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (finalText) finalBaseRef.current += finalText;
      setTranscript(finalBaseRef.current + interim);
    };
    rec.onend = () => setDictating(false);
    rec.onerror = () => setDictating(false);
    try { rec.start(); setDictating(true); } catch { /* noop */ }
  };

  // ── 3) Compartir por WhatsApp ──────────────────────────────────────────────
  const shareWhatsApp = async () => {
    setSharing(true);
    try {
      const status = job.status === 'done' ? (es ? 'Completado' : 'Completed')
        : job.status === 'notdone' ? 'Not Done' : (es ? 'Pendiente' : 'Pending');
      const lines = [
        `*Guajiro & Sons — Job #${job.job_id || ''}*`,
        `📍 ${job.address || ''}${job.city ? `, ${job.city}` : ''} ${job.zip || ''}`,
        `📌 ${es ? 'Estado' : 'Status'}: ${status}`,
        job.reason ? `⚠️ ${es ? 'Razón' : 'Reason'}: ${job.reason}` : '',
        transcript.trim() ? `📝 ${transcript.trim()}` : '',
        audioBlob ? (es ? '🎙️ Nota de voz adjunta.' : '🎙️ Voice note attached.') : '',
      ].filter(Boolean);
      const text = lines.join('\n');

      const files: File[] = [];
      if (audioBlob) {
        files.push(new File([audioBlob], `nota-voz-${job.job_id || 'job'}.webm`, { type: audioBlob.type || 'audio/webm' }));
      }
      for (const p of (photos || []).slice(0, 8)) {
        if (!p?.photo_url) continue;
        try {
          const resp = await fetch(p.photo_url);
          const blob = await resp.blob();
          files.push(new File([blob], `foto-${job.job_id || 'job'}-${files.length}.jpg`, { type: blob.type || 'image/jpeg' }));
        } catch { /* foto no descargable: se comparte el resto */ }
      }

      const nav: any = navigator as any;
      if (files.length && nav.canShare && nav.canShare({ files })) {
        try { await nav.share({ files, text }); setSharing(false); return; } catch { /* sigue al fallback */ }
      }
      if (nav.share) {
        try { await nav.share({ text }); setSharing(false); return; } catch { /* sigue al fallback */ }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    } catch (e: any) {
      flash((es ? 'Error al compartir: ' : 'Share error: ') + (e?.message || e));
    }
    setSharing(false);
  };

  return (
    <div style={boxStyle}>
      <div style={{ fontSize: 11, color: '#c8acff', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, fontWeight: 800 }}>
        🎙️ {es ? 'Nota de voz · dictado · WhatsApp (piloto)' : 'Voice note · dictation · WhatsApp (pilot)'}
      </div>

      {/* Grabación */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        {!recording
          ? <button onClick={startRecording} style={{ ...btnStyle, background: '#ff334822', border: '1px solid #ff3348', color: '#ff6677' }}>⏺ {es ? 'Grabar nota de voz' : 'Record voice note'}</button>
          : <button onClick={stopRecording} style={{ ...btnStyle, background: '#ff3348', border: '1px solid #ff3348', color: '#fff' }}>⏹ {es ? 'Detener' : 'Stop'} ({seconds}s)</button>}
        {audioUrl && !recording && <audio controls src={audioUrl} style={{ height: 34, maxWidth: 210 }} />}
        {audioBlob && !attached && (
          <button onClick={attachAudio} disabled={attaching} style={{ ...btnStyle, background: '#9d5fff22', border: '1px solid #9d5fff', color: '#c8acff', opacity: attaching ? 0.5 : 1 }}>
            {attaching ? '…' : (es ? '📎 Adjuntar al trabajo' : '📎 Attach to job')}
          </button>
        )}
        {attached && <span style={{ fontSize: 11, color: '#00dc85', fontWeight: 700 }}>✓ {es ? 'Adjunta' : 'Attached'}</span>}
      </div>

      {/* Dictado a texto */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
        <button onClick={toggleDictation} style={{ ...btnStyle, background: dictating ? '#ffbe00' : '#ffbe0022', border: '1px solid #ffbe00', color: dictating ? '#04091c' : '#ffbe00' }}>
          {dictating ? (es ? '🎤 Escuchando… toca para parar' : '🎤 Listening… tap to stop') : (es ? '🎤 Dictar en español' : '🎤 Dictate in Spanish')}
        </button>
        {transcript.trim() && onUseText && (
          <button onClick={() => { onUseText(transcript.trim()); flash(es ? 'Texto aplicado como nota del trabajo.' : 'Text applied as the job note.'); }}
            style={{ ...btnStyle, background: '#00dc8522', border: '1px solid #00dc85', color: '#00dc85' }}>
            ✓ {es ? 'Usar como nota del trabajo' : 'Use as job note'}
          </button>
        )}
      </div>
      <textarea
        value={transcript}
        onChange={(e) => setTranscript(e.target.value)}
        placeholder={es ? 'El texto dictado aparece aquí y lo puedes corregir antes de aplicarlo…' : 'Dictated text appears here and you can edit it before applying…'}
        style={{ width: '100%', boxSizing: 'border-box', background: '#071327', border: '1px solid #162e58', borderRadius: 8, padding: '8px 10px', color: '#e6eefc', fontSize: 11, fontFamily: "'Barlow',sans-serif", outline: 'none', minHeight: 44, resize: 'vertical' }}
      />

      {/* Compartir */}
      <div style={{ marginTop: 8 }}>
        <button onClick={shareWhatsApp} disabled={sharing} style={{ ...btnStyle, width: '100%', background: '#25d36622', border: '1px solid #25d366', color: '#25d366', opacity: sharing ? 0.5 : 1 }}>
          {sharing ? '…' : (es ? '📤 Compartir por WhatsApp (fotos + texto)' : '📤 Share via WhatsApp (photos + text)')}
        </button>
      </div>

      {msg && <div style={{ fontSize: 11, color: '#8aa0c8', marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

export default VoiceNoteTools;
