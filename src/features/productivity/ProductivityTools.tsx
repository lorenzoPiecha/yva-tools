import { useEffect, useState } from 'react';
import { BookOpen, Check, Pause, Play, Plus, Printer, RotateCcw, SkipForward, Trash2 } from 'lucide-react';
import { NumberField } from '../../components/NumberField';
import './productivity.css';

type Task = { id: number; text: string; done: boolean };
type Flashcard = { id: number; front: string; back: string };
type ResumeProfile = { name: string; title: string; email: string; phone: string; location: string; links: string; summary: string; skills: string; languages: string; courses: string };
type ResumeExperience = { id: number; role: string; company: string; period: string; details: string };
type ResumeEducation = { id: number; course: string; institution: string; period: string; details: string };
const TASKS_KEY = 'yva-productivity-tasks-v1'; const CARDS_KEY = 'yva-study-cards-v1';
function readLocal<T>(key: string, fallback: T): T { try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; } catch { return fallback; } }
export function getPomodoroDuration(mode: 'focus' | 'break', focusMinutes: number, breakMinutes: number) { return (mode === 'focus' ? focusMinutes : breakMinutes) * 60; }

function Panel({ title, description, children }: { title: string; description: string; children: React.ReactNode }) { return <section className="web-tool-panel productivity-panel"><header className="web-panel-heading"><h2>{title}</h2><p>{description}</p></header>{children}</section>; }

function Pomodoro() {
  const [focusMinutes, setFocusMinutes] = useState(25); const [breakMinutes, setBreakMinutes] = useState(5); const [mode, setMode] = useState<'focus' | 'break'>('focus'); const [remaining, setRemaining] = useState(1500); const [running, setRunning] = useState(false); const [sessions, setSessions] = useState(0); const [announcement, setAnnouncement] = useState('');
  useEffect(() => { if (!running) return; const timer = window.setInterval(() => setRemaining((current) => Math.max(0, current - 1)), 1000); return () => window.clearInterval(timer); }, [running]);
  useEffect(() => { if (!running || remaining > 0) return; const next = mode === 'focus' ? 'break' : 'focus'; setAnnouncement(mode === 'focus' ? 'Sessão de foco concluída. A pausa começou.' : 'Pausa concluída. Uma nova sessão de foco começou.'); if (mode === 'focus') setSessions((number) => number + 1); setMode(next); setRemaining(getPomodoroDuration(next, focusMinutes, breakMinutes)); }, [running, remaining, mode, focusMinutes, breakMinutes]);
  const reset = () => { setRunning(false); setRemaining(getPomodoroDuration(mode, focusMinutes, breakMinutes)); };
  const selectMode = (next: 'focus' | 'break') => { setRunning(false); setMode(next); setRemaining(getPomodoroDuration(next, focusMinutes, breakMinutes)); };
  const display = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
  return <Panel title="Temporizador Pomodoro" description="Trabalhe em blocos de foco e faça pausas. O contador funciona enquanto esta página estiver aberta."><div className="file-tabs"><button type="button" className={mode === 'focus' ? 'selected' : ''} onClick={() => selectMode('focus')}>Foco</button><button type="button" className={mode === 'break' ? 'selected' : ''} onClick={() => selectMode('break')}>Pausa</button></div><div className={`pomodoro-clock ${mode}`}><span>{mode === 'focus' ? 'SESSÃO DE FOCO' : 'PAUSA'}</span><strong role="timer" aria-live="off" aria-label={`Tempo restante: ${display}`}>{display}</strong><small>{sessions} sessão(ões) concluída(s)</small></div><span className="sr-only" role="status" aria-live="polite">{announcement}</span><div className="electronics-fields"><label className="text-field"><span>Foco (minutos)</span><NumberField label="Minutos de foco" min="1" max="180" step="1" disabled={running} value={focusMinutes} onChange={(raw) => { const value = Math.max(1, Math.min(180, Number(raw) || 1)); setFocusMinutes(value); if (mode === 'focus') setRemaining(value * 60); }}/></label><label className="text-field"><span>Pausa (minutos)</span><NumberField label="Minutos de pausa" min="1" max="60" step="1" disabled={running} value={breakMinutes} onChange={(raw) => { const value = Math.max(1, Math.min(60, Number(raw) || 1)); setBreakMinutes(value); if (mode === 'break') setRemaining(value * 60); }}/></label></div><div className="file-actions"><button type="button" className="primary-button" onClick={() => setRunning((value) => !value)}>{running ? <><Pause size={15}/> Pausar</> : <><Play size={15}/> Iniciar foco</>}</button><button type="button" className="text-button" onClick={reset}><RotateCcw size={14}/> Reiniciar</button><button type="button" className="text-button" onClick={() => selectMode(mode === 'focus' ? 'break' : 'focus')}><SkipForward size={14}/> Pular etapa</button></div></Panel>;
}

function TaskList() {
  const [tasks, setTasks] = useState<Task[]>(() => readLocal(TASKS_KEY, [])); const [input, setInput] = useState('');
  useEffect(() => { try { localStorage.setItem(TASKS_KEY, JSON.stringify(tasks)); } catch { /* storage can be disabled */ } }, [tasks]);
  const add = () => { const text = input.trim(); if (!text || text.length > 160) return; setTasks((current) => [...current, { id: Date.now() + Math.floor(Math.random() * 1000), text, done: false }]); setInput(''); };
  return <Panel title="Lista de tarefas" description="Adicione itens, marque o que concluiu e retome a lista neste navegador."><form className="task-entry" onSubmit={(event) => { event.preventDefault(); add(); }}><input aria-label="Nova tarefa" maxLength={160} value={input} onChange={(event) => setInput(event.target.value)} placeholder="O que você precisa fazer?"/><button className="primary-button" type="submit" disabled={!input.trim()}>Adicionar</button></form>{tasks.length ? <ul className="task-list">{tasks.map((task) => <li key={task.id} className={task.done ? 'done' : ''}><button className="task-check" aria-label={task.done ? `Reabrir ${task.text}` : `Concluir ${task.text}`} onClick={() => setTasks((current) => current.map((item) => item.id === task.id ? { ...item, done: !item.done } : item))}>{task.done && <Check size={15}/>}</button><span>{task.text}</span><button className="icon-button" aria-label={`Excluir ${task.text}`} onClick={() => setTasks((current) => current.filter((item) => item.id !== task.id))}><Trash2 size={15}/></button></li>)}</ul> : <p className="electronics-note">Sua lista está vazia. As tarefas ficam salvas somente neste dispositivo.</p>}{tasks.length > 0 && <button className="text-button" onClick={() => setTasks((current) => current.filter((item) => !item.done))}>Remover concluídas</button>}<p className="electronics-note">Dados guardados no armazenamento local deste navegador; limpar os dados do site pode apagá-los.</p></Panel>;
}

function Flashcards() {
  const [cards, setCards] = useState<Flashcard[]>(() => readLocal(CARDS_KEY, [])); const [front, setFront] = useState(''); const [back, setBack] = useState(''); const [index, setIndex] = useState(0); const [revealed, setRevealed] = useState(false);
  useEffect(() => { try { localStorage.setItem(CARDS_KEY, JSON.stringify(cards)); } catch { /* storage can be disabled */ } }, [cards]);
  const add = () => { const question = front.trim(); const answer = back.trim(); if (!question || !answer || question.length > 300 || answer.length > 1000) return; setCards((current) => [...current, { id: Date.now(), front: question, back: answer }]); setFront(''); setBack(''); setIndex(cards.length); setRevealed(false); };
  const current = cards[index];
  return <Panel title="Cartões de estudo" description="Crie perguntas e respostas e revele cada cartão para praticar a lembrança ativa."><div className="flashcard-form"><label className="text-field"><span>Pergunta (até 300 caracteres)</span><textarea maxLength={300} rows={2} value={front} onChange={(event) => setFront(event.target.value)}/></label><label className="text-field"><span>Resposta (até 1.000 caracteres)</span><textarea maxLength={1000} rows={3} value={back} onChange={(event) => setBack(event.target.value)}/></label><button className="primary-button" onClick={add} disabled={!front.trim() || !back.trim()}><BookOpen size={15}/> Salvar cartão</button></div>{current ? <div className="study-card"><span>{index + 1} / {cards.length}</span><strong>{revealed ? current.back : current.front}</strong><div className="file-actions"><button className="primary-button" onClick={() => setRevealed((value) => !value)}>{revealed ? 'Ver pergunta' : 'Revelar resposta'}</button><button className="text-button" onClick={() => { setIndex((value) => (value + 1) % cards.length); setRevealed(false); }}>Próximo cartão</button><button className="icon-button" aria-label="Excluir cartão atual" onClick={() => { const remaining = cards.filter((card) => card.id !== current.id); setCards(remaining); setIndex(Math.max(0, Math.min(index, remaining.length - 1))); setRevealed(false); }}><Trash2 size={15}/></button></div></div> : <p className="electronics-note">Ainda não há cartões. Crie uma pergunta e uma resposta acima para começar.</p>}<p className="electronics-note">Cartões salvos localmente neste navegador.</p></Panel>;
}

function ResumeBuilder() {
  const [profile, setProfile] = useState<ResumeProfile>({ name: '', title: '', email: '', phone: '', location: '', links: '', summary: '', skills: '', languages: '', courses: '' });
  const [experiences, setExperiences] = useState<ResumeExperience[]>([]);
  const [education, setEducation] = useState<ResumeEducation[]>([]);
  useEffect(() => {
    document.body.classList.add('printing-resume');
    return () => document.body.classList.remove('printing-resume');
  }, []);
  const updateProfile = (key: keyof ResumeProfile) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setProfile((current) => ({ ...current, [key]: event.target.value }));
  const updateExperience = (id: number, key: keyof Omit<ResumeExperience, 'id'>) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setExperiences((current) => current.map((item) => item.id === id ? { ...item, [key]: event.target.value } : item));
  const updateEducation = (id: number, key: keyof Omit<ResumeEducation, 'id'>) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEducation((current) => current.map((item) => item.id === id ? { ...item, [key]: event.target.value } : item));
  const addExperience = () => setExperiences((current) => [...current, { id: Date.now() + current.length, role: '', company: '', period: '', details: '' }]);
  const addEducation = () => setEducation((current) => [...current, { id: Date.now() + current.length, course: '', institution: '', period: '', details: '' }]);
  const listValues = (text: string) => text.split(/[,;·\n]/).map((item) => item.trim()).filter(Boolean);
  const bulletLines = (text: string) => text.split('\n').map((line) => line.trim().replace(/^[•*-]\s*/, '')).filter(Boolean);
  const hasContact = [profile.email, profile.phone, profile.location, profile.links].some((item) => item.trim());
  return <section className="web-tool-panel productivity-panel resume-tool-panel">
    <header className="web-panel-heading"><h2>Gerador de currículo</h2><p>Preencha os campos, confira a prévia e imprima ou salve em PDF pelo navegador.</p></header>
    <p className="resume-privacy-note">Seus dados ficam apenas nesta página e não são enviados nem salvos. Evite incluir CPF, RG, data de nascimento ou endereço completo.</p>
    <div className="resume-builder-layout">
      <div className="resume-controls">
        <fieldset className="resume-fieldset"><legend>Dados profissionais</legend>
          <label className="text-field"><span>Nome completo</span><input value={profile.name} onChange={updateProfile('name')} maxLength={100} autoComplete="name" placeholder="Seu nome"/></label>
          <label className="text-field"><span>Cargo ou área de atuação</span><input value={profile.title} onChange={updateProfile('title')} maxLength={100} placeholder="Ex.: Assistente administrativo"/></label>
          <div className="resume-form-grid"><label className="text-field"><span>E-mail</span><input type="email" value={profile.email} onChange={updateProfile('email')} maxLength={150} autoComplete="email" placeholder="voce@exemplo.com"/></label><label className="text-field"><span>Telefone</span><input type="tel" value={profile.phone} onChange={updateProfile('phone')} maxLength={40} autoComplete="tel" placeholder="(11) 99999-9999"/></label></div>
          <label className="text-field"><span>Cidade e estado</span><input value={profile.location} onChange={updateProfile('location')} maxLength={100} autoComplete="address-level2" placeholder="Cidade, UF"/></label>
          <label className="text-field"><span>LinkedIn, portfólio ou site</span><input value={profile.links} onChange={updateProfile('links')} maxLength={240} placeholder="linkedin.com/in/seu-nome · portfolio.com"/></label>
          <label className="text-field"><span>Resumo profissional</span><textarea rows={4} value={profile.summary} onChange={updateProfile('summary')} maxLength={1000} placeholder="Resuma sua experiência, especialidades e objetivo profissional."/></label>
        </fieldset>
        <fieldset className="resume-fieldset"><legend>Experiência profissional</legend>
          {experiences.map((item, index) => <div className="resume-entry-form" key={item.id}><div className="resume-entry-heading"><strong>Experiência {index + 1}</strong><button type="button" className="icon-button" aria-label={`Remover experiência ${index + 1}`} onClick={() => setExperiences((current) => current.filter((entry) => entry.id !== item.id))}><Trash2 size={15}/></button></div><label className="text-field"><span>Cargo</span><input value={item.role} onChange={updateExperience(item.id, 'role')} maxLength={100} placeholder="Ex.: Analista de suporte"/></label><label className="text-field"><span>Empresa</span><input value={item.company} onChange={updateExperience(item.id, 'company')} maxLength={120} placeholder="Empresa"/></label><label className="text-field"><span>Período</span><input value={item.period} onChange={updateExperience(item.id, 'period')} maxLength={60} placeholder="Jan 2023 – atual"/></label><label className="text-field"><span>Atividades e resultados (uma linha por item)</span><textarea rows={3} value={item.details} onChange={updateExperience(item.id, 'details')} maxLength={1200} placeholder="• Atividade ou resultado mensurável"/></label></div>)}
          <button type="button" className="text-button" onClick={addExperience}><Plus size={15}/> Adicionar experiência</button>
        </fieldset>
        <fieldset className="resume-fieldset"><legend>Formação</legend>
          {education.map((item, index) => <div className="resume-entry-form" key={item.id}><div className="resume-entry-heading"><strong>Formação {index + 1}</strong><button type="button" className="icon-button" aria-label={`Remover formação ${index + 1}`} onClick={() => setEducation((current) => current.filter((entry) => entry.id !== item.id))}><Trash2 size={15}/></button></div><label className="text-field"><span>Curso ou formação</span><input value={item.course} onChange={updateEducation(item.id, 'course')} maxLength={120} placeholder="Ex.: Administração"/></label><label className="text-field"><span>Instituição</span><input value={item.institution} onChange={updateEducation(item.id, 'institution')} maxLength={120} placeholder="Instituição de ensino"/></label><label className="text-field"><span>Período ou conclusão</span><input value={item.period} onChange={updateEducation(item.id, 'period')} maxLength={60} placeholder="2020 – 2023"/></label><label className="text-field"><span>Detalhes (opcional)</span><textarea rows={2} value={item.details} onChange={updateEducation(item.id, 'details')} maxLength={500} placeholder="Ênfase, situação ou informação relevante"/></label></div>)}
          <button type="button" className="text-button" onClick={addEducation}><Plus size={15}/> Adicionar formação</button>
        </fieldset>
        <fieldset className="resume-fieldset"><legend>Competências e informações adicionais</legend>
          <label className="text-field"><span>Competências (separe por vírgula ou linha)</span><textarea rows={3} value={profile.skills} onChange={updateProfile('skills')} maxLength={800} placeholder="Excel, atendimento ao cliente, organização"/></label>
          <label className="text-field"><span>Idiomas e níveis</span><input value={profile.languages} onChange={updateProfile('languages')} maxLength={300} placeholder="Português nativo, inglês intermediário"/></label>
          <label className="text-field"><span>Cursos e certificações</span><textarea rows={3} value={profile.courses} onChange={updateProfile('courses')} maxLength={600} placeholder="Nome do curso — instituição — ano"/></label>
        </fieldset>
        <button type="button" className="primary-button resume-print-button" onClick={() => window.print()}><Printer size={16}/> Imprimir / salvar como PDF</button>
        <p className="electronics-note">Na janela de impressão, selecione “Salvar como PDF” para baixar o currículo.</p>
      </div>
      <article className="resume-paper" aria-label="Prévia do currículo">
        <header className="resume-paper-header"><h1>{profile.name.trim() || 'Seu nome'}</h1>{profile.title.trim() && <p className="resume-professional-title">{profile.title}</p>}{hasContact && <ul className="resume-contact">{[profile.email, profile.phone, profile.location, ...listValues(profile.links)].filter((item) => item.trim()).map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>}</header>
        {profile.summary.trim() && <section className="resume-paper-section"><h2>Resumo profissional</h2><p>{profile.summary}</p></section>}
        {experiences.some((item) => item.role || item.company || item.details) && <section className="resume-paper-section"><h2>Experiência profissional</h2>{experiences.filter((item) => item.role || item.company || item.details).map((item) => <div className="resume-paper-entry" key={item.id}><div className="resume-paper-entry-heading"><strong>{item.role || item.company}</strong>{item.period && <span>{item.period}</span>}</div>{item.role && item.company && <p className="resume-company">{item.company}</p>}{bulletLines(item.details).length > 0 && <ul>{bulletLines(item.details).map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ul>}</div>)}</section>}
        {education.some((item) => item.course || item.institution || item.details) && <section className="resume-paper-section"><h2>Formação</h2>{education.filter((item) => item.course || item.institution || item.details).map((item) => <div className="resume-paper-entry" key={item.id}><div className="resume-paper-entry-heading"><strong>{item.course || item.institution}</strong>{item.period && <span>{item.period}</span>}</div>{item.course && item.institution && <p className="resume-company">{item.institution}</p>}{item.details && <p>{item.details}</p>}</div>)}</section>}
        {listValues(profile.skills).length > 0 && <section className="resume-paper-section"><h2>Competências</h2><p>{listValues(profile.skills).join(' · ')}</p></section>}
        {profile.languages.trim() && <section className="resume-paper-section"><h2>Idiomas</h2><p>{profile.languages}</p></section>}
        {profile.courses.trim() && <section className="resume-paper-section"><h2>Cursos e certificações</h2><ul>{bulletLines(profile.courses.replace(/[,;]/g, '\n')).map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ul></section>}
      </article>
    </div>
  </section>;
}

export function ProductivityTool({ slug }: { slug: string }) {
  if (slug === 'pomodoro') return <Pomodoro/>;
  if (slug === 'lista-tarefas') return <TaskList/>;
  if (slug === 'cartoes-estudo') return <Flashcards/>;
  if (slug === 'gerador-curriculo') return <ResumeBuilder/>;
  return null;
}
