import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppShell from './components/AppShell';
import { ShareProvider } from './components/ShareSheet';
import { PageLoading } from './components/ui';
import { useAuth } from './context/AuthContext';
import { Login, Signup, ForgotPassword, ResetPassword } from './pages/Auth';
import Onboarding from './pages/Onboarding';
import Home from './pages/Home';
import Explore, { Search } from './pages/Explore';
import Create from './pages/Create';
import PostPage from './pages/PostPage';
import { CategoryPage, TagPage, PromptPage, Highlights } from './pages/CategoryPage';
import Chats from './pages/Chats';
import { Inbox, Notifications } from './pages/Inbox';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import { Saved, Drafts, Badges } from './pages/Library';
import { Guidelines, Privacy, Terms, Support, NotFound } from './pages/Static';
import { afterAuth } from './lib/draft';
import Admin from './pages/Admin';
import Leaderboard from './pages/Leaderboard';
import Timus from './pages/Timus';
import Invite, { Join } from './pages/Invite';
import Advice, { AskAdvice } from './pages/Advice';

/** Requires a signed-in, onboarded account. */
function Protected({ children, allowNew = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!allowNew && !user.onboarded) return <Navigate to="/welcome" replace />;
  return children;
}

/** Visitors can write a post straight away; they only need an account to publish it. */
function OpenCreate() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (user || location.search.includes('edit=')) return <Protected><Create /></Protected>;
  return <Create />;
}

/** Guest-only pages (login/signup) bounce signed-in users home. */
function GuestOnly({ children }) {
  const location = useLocation();
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  if (user) return <Navigate to={user.onboarded ? afterAuth(location.state?.from) : '/welcome'} replace />;
  return children;
}

function HomeOrLanding() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  if (!user) return <Home standalone />;
  if (!user.onboarded) return <Navigate to="/welcome" replace />;
  return <AppShell />;
}

const P = (el) => <Protected>{el}</Protected>;

export default function App() {
  return (
    <ShareProvider>
    <Routes>
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/signup" element={<GuestOnly><Signup /></GuestOnly>} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/join/:username" element={<Join />} />
      <Route path="/welcome" element={<Protected allowNew><Onboarding /></Protected>} />

      {/* Home: TIMU and six doors into the app (full screen for visitors) */}
      <Route path="/" element={<HomeOrLanding />}>
        <Route index element={<Home />} />
      </Route>

      {/* Main layout */}
      <Route element={<AppShell />}>
        <Route path="/p/:id" element={<PostPage />} />
        <Route path="/c/:slug" element={<CategoryPage />} />
        <Route path="/tags/:tag" element={<TagPage />} />
        <Route path="/prompts/:id" element={<PromptPage />} />
        <Route path="/highlights" element={<Highlights />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/timus" element={<Timus />} />
        <Route path="/c/today-i-messed-up" element={<Navigate to="/timus" replace />} />
        <Route path="/advice" element={<Advice />} />
        <Route path="/advice/ask" element={P(<AskAdvice />)} />
        <Route path="/u/:username" element={<Profile />} />
        <Route path="/search" element={<Search />} />
        <Route path="/create" element={<OpenCreate />} />
        <Route path="/notifications" element={P(<Notifications />)} />
        <Route path="/inbox" element={P(<Inbox />)} />
        <Route path="/saved" element={P(<Saved />)} />
        <Route path="/drafts" element={P(<Drafts />)} />
        <Route path="/invite" element={P(<Invite />)} />
        <Route path="/badges" element={P(<Badges />)} />
        <Route path="/guidelines" element={<Guidelines />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/support" element={<Support />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Wide pages */}
      <Route element={<AppShell wide />}>
        <Route path="/explore" element={<Explore />} />
        <Route path="/chats" element={P(<Chats />)} />
        <Route path="/chats/:id" element={P(<Chats />)} />
        <Route path="/settings/*" element={P(<Settings />)} />
        {/* Staff moderation tools: reachable by direct URL only, not linked anywhere in the UI. */}
        <Route path="/admin" element={P(<Admin />)} />
        <Route path="/admin/:section" element={P(<Admin />)} />
      </Route>
    </Routes>
    </ShareProvider>
  );
}
