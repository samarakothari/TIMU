import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import { CrisisCard, Empty } from '../components/ui';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const Page = ({ title, updated, children }) => (
  <main className="main-col">
    <article className="card pad flush-mobile">
      <h1 className="h-page">{title}</h1>
      {updated && <p className="tiny muted mt-4">Last updated {updated}</p>}
      <div className="prose mt-16">{children}</div>
    </article>
  </main>
);

export function Guidelines() {
  return (
    <Page title="Community Guidelines" updated="December 2026">
      <p>TIMU is a place to be honest about real life — the messy, funny, hard parts — without being judged. These guidelines keep it that way. They apply everywhere: posts, comments, profiles and chats, <strong>including anonymous posts</strong>.</p>
      <h2>💜 Be kind</h2>
      <ul>
        <li>Disagree with ideas, not people. Hot takes are welcome; personal attacks are not.</li>
        <li>When someone is venting, they may not want advice. Check the post’s purpose before you reply.</li>
        <li>Use reactions and “Helpful” to lift people up. There are no popularity rankings here on purpose.</li>
      </ul>
      <h2>🚫 Not allowed</h2>
      <ul>
        <li><strong>Bullying and harassment</strong> — insults, mocking, pile-ons, or encouraging anyone to hurt themselves.</li>
        <li><strong>Gossip and call-outs</strong> — posting about real, identifiable people (classmates, teachers, exes) to embarrass or expose them.</li>
        <li><strong>Doxxing and personal info</strong> — names with schools, addresses, phone numbers, emails, social handles or photos of other people without consent.</li>
        <li><strong>Sharing private conversations</strong> — screenshots of chats, DMs or group messages from other apps.</li>
        <li><strong>Unmasking anonymous posters</strong> — guessing, asking or hinting at who wrote an anonymous post.</li>
        <li><strong>Hate</strong> — attacking people for who they are (race, religion, gender, sexuality, disability, caste, nationality and so on).</li>
        <li><strong>Sexual content</strong> of any kind, and any sexual or romantic approach toward minors.</li>
        <li><strong>Threats and violence</strong>, weapons, or promoting dangerous challenges, drugs or eating-disorder content.</li>
        <li><strong>Spam and scams</strong> — ads, link drops, follow-for-follow, impersonation or fake accounts.</li>
        <li><strong>Asking people to move to other apps</strong> or sharing contact details. Keep chats on TIMU, where you can block and report.</li>
      </ul>
      <h2>👻 Anonymous doesn’t mean unmoderated</h2>
      <p>Anonymous posts hide your name from other users, but they follow the same rules. Our moderators can see who wrote content when they need to enforce these guidelines, every look is logged, and they will never reveal it to other users.</p>
      <h2>🆘 If you’re struggling</h2>
      <p>If a post mentions self-harm or suicide, we’ll show support resources and our safety team may review it. If you’re in immediate danger, please contact local emergency services. You’ll find helplines on the <Link to="/support">Help page</Link>.</p>
      <h2>⚖️ What happens if rules are broken</h2>
      <ul>
        <li>Content can be held for review, hidden or removed. Content reported by several people is hidden automatically until a moderator looks at it.</li>
        <li>Accounts can get a warning, a temporary suspension (read-only), or a ban for serious or repeated violations.</li>
        <li>You’ll get a message in your Inbox explaining the decision, and you can <Link to="/settings/standing">appeal</Link> within 30 days. A different moderator reviews appeals.</li>
      </ul>
      <h2>🚩 Reporting</h2>
      <p>Use the ••• menu on any post, comment, profile, advice answer or chat message to report it. Reports are confidential — the person is never told who reported them. You can also block or mute anyone.</p>
    </Page>
  );
}

export function Privacy() {
  return (
    <Page title="Privacy Policy" updated="December 2026">
      <p>We built TIMU for people aged 13–22, so we collect as little as we can and give you control over the rest.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account info:</strong> email, username, display name, password (stored only as a secure hash) and date of birth (to check you’re 13–22 and set safe defaults). Your birth date is never shown to anyone.</li>
        <li><strong>What you post:</strong> posts, comments, reactions, votes, chat messages, and images. Images are re-encoded and their location/camera metadata (EXIF) is removed.</li>
        <li><strong>Activity:</strong> who you follow, categories you follow, notifications, recent searches, and the days you were active (for basic, aggregate stats).</li>
        <li><strong>Sessions:</strong> sign-in time and browser type, so you can see and sign out devices in Settings.</li>
      </ul>
      <h2>What we don’t do</h2>
      <ul>
        <li>We don’t sell your data or show targeted ads.</li>
        <li>We don’t reveal who wrote anonymous posts to other users.</li>
        <li>We don’t read chats for fun. Automatic safety checks run when you send, and a moderator only sees a message if it’s reported or flagged by those checks.</li>
        <li>We don’t offer disappearing messages or photos in chats.</li>
      </ul>
      <h2>AI on TIMU</h2>
      <p>When you ask a question in Advice Corner, its text (never your name, username or age) is sent to Anthropic, whose Claude model writes the panel’s answers. TIMU’s own example posts and answers, and stories from TIMU Originals, are written with AI too. Don’t put names or contact details in a question.</p>
      <h2>Under-18 defaults</h2>
      <p>If you’re under 18, your account starts private, hidden from search and suggestions, with follower counts hidden and mentions limited to people you follow. Adults need your approval to follow you, and can’t chat with you unless you follow them.</p>
      <h2>Who can see what</h2>
      <ul>
        <li>Public posts can be seen by anyone on TIMU. Private accounts’ posts are only visible to approved followers.</li>
        <li>Moderators can see reported content and, when needed to enforce our guidelines, the account behind anonymous content. These views are logged.</li>
      </ul>
      <h2>Your controls</h2>
      <ul>
        <li>Download all your data or delete your account at any time in <Link to="/settings">Settings → Account</Link>.</li>
        <li>When you delete your account, your profile and content are removed. We keep minimal records of safety decisions to prevent abuse.</li>
      </ul>
      <h2>Contact</h2>
      <p>Questions or data requests? Use the <Link to="/support">support form</Link> and choose “Privacy or data request”.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of Use" updated="December 2026">
      <p>By using TIMU you agree to these terms and our <Link to="/guidelines">Community Guidelines</Link>.</p>
      <h2>Who can use TIMU</h2>
      <p>You must be between 13 and 22 years old. If you’re under the age of digital consent where you live, you need a parent or guardian’s permission. One person, one account — don’t impersonate anyone.</p>
      <h2>Your content</h2>
      <p>You own what you post. You give TIMU permission to display it on the service so others can see it. Don’t post anything you don’t have the right to share, including other people’s photos or private messages.</p>
      <h2>Safety and moderation</h2>
      <p>We may review, hold, hide or remove content and restrict accounts that break our guidelines or the law. Automated tools help flag content, and people make final decisions on reports and appeals. We may contact emergency services if we believe someone is at serious risk.</p>
      <h2>Not professional advice</h2>
      <p>Advice from other users is just their opinion. It isn’t medical, legal or mental-health advice. In an emergency, contact local emergency services.</p>
      <h2>Changes</h2>
      <p>We may update these terms. If changes are significant, we’ll tell you in the app.</p>
    </Page>
  );
}

export function Support() {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const [topics, setTopics] = useState({});
  const [f, setF] = useState({ topic: 'account', message: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => { api.get('/support/topics').then((d) => setTopics(d.topics)).catch(() => {}); }, []);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.post('/support', f); setSent(true); toast('Message sent'); } catch (er) { error(er); } finally { setBusy(false); }
  };
  return (
    <main className="main-col">
      <div className="pad-x mb-16"><h1 className="h-page">Help & support</h1><p className="muted small">We’re a small team, and we read every message.</p></div>
      <div className="stack gap-16 pad-x">
        <CrisisCard />
        <section className="card pad">
          <h2 className="h-section">Quick help</h2>
          <div className="stack gap-6 mt-8 small">
            <span>🚩 <b>Someone is bothering you?</b> Use ••• → Block or Report on their post, comment or profile.</span>
            <span>👻 <b>Worried about anonymity?</b> Anonymous posts never show on your profile. Only moderators can see who wrote them, and only when enforcing the rules.</span>
            <span>⚖️ <b>Disagree with a decision?</b> Appeal it in <Link className="link" to="/settings/standing">Settings → Account standing</Link>.</span>
            <span>🔑 <b>Forgot your password?</b> <Link className="link" to="/forgot-password">Reset it here</Link>.</span>
          </div>
        </section>
        <section className="card pad">
          <h2 className="h-section">Contact the TIMU team</h2>
          {sent ? (
            <Empty emoji="📬" title="Thanks — we got your message" action={<button className="btn btn-soft" onClick={() => { setSent(false); setF({ ...f, message: '' }); }}>Send another</button>}>
              {user ? 'We’ll reply in your Inbox.' : 'We’ll reply by email.'} If you’re reporting something urgent about someone’s safety, please also contact local emergency services.
            </Empty>
          ) : (
            <form className="stack gap-12 mt-12" onSubmit={submit}>
              <div className="field"><label htmlFor="sp-t">What’s it about?</label>
                <select id="sp-t" className="select" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}>
                  {Object.entries(topics).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              {!user && <div className="field"><label htmlFor="sp-e">Your email</label><input id="sp-e" className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /><span className="hint">So we can reply. We won’t use it for anything else.</span></div>}
              <div className="field"><label htmlFor="sp-m">Message</label><textarea id="sp-m" className="textarea" rows={6} minLength={10} maxLength={2000} required value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Tell us what happened. Please don’t include passwords." /></div>
              <div><button className="btn btn-primary" disabled={busy || f.message.trim().length < 10}><Icon name="send" size={16} /> {busy ? 'Sending…' : 'Send'}</button></div>
            </form>
          )}
        </section>
        <p className="tiny muted center row gap-8 wrap"><Link to="/guidelines">Guidelines</Link>·<Link to="/privacy">Privacy</Link>·<Link to="/terms">Terms</Link></p>
      </div>
    </main>
  );
}

export function NotFound() {
  return (
    <main className="main-col">
      <Empty emoji="🧭" title="Page not found" action={<Link to="/" className="btn btn-primary">Back home</Link>}>This page doesn’t exist, or it was moved.</Empty>
    </main>
  );
}
