import { Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthContext.tsx';
import { RequireAuth } from './auth/RequireAuth.tsx';
import { AppHeader } from './components/AppHeader.tsx';
import { ROUTES } from './routes.ts';
import { ArtDemoScreen } from './screens/ArtDemoScreen.tsx';
import { HomeScreen } from './screens/HomeScreen.tsx';
import { HowToPlayScreen } from './screens/HowToPlayScreen.tsx';
import { LayoutCheckScreen } from './screens/LayoutCheckScreen.tsx';
import { LeaderboardScreen } from './screens/LeaderboardScreen.tsx';
import { LoginScreen } from './screens/LoginScreen.tsx';
import { NotFoundScreen } from './screens/NotFoundScreen.tsx';
import { PlayScreen } from './screens/PlayScreen.tsx';
import { ProfileScreen } from './screens/ProfileScreen.tsx';
import { RegisterScreen } from './screens/RegisterScreen.tsx';
import { SelfCheckScreen } from './screens/SelfCheckScreen.tsx';
import { TestFightScreen } from './screens/TestFightScreen.tsx';

/** The app shell (task P1-D4): the header over every screen, and the routes. */
export function App() {
  return (
    <AuthProvider>
      <div className="app">
        <AppHeader />
        <main className="app__main">
          <Routes>
            <Route path={ROUTES.home} element={<HomeScreen />} />
            <Route path={ROUTES.login} element={<LoginScreen />} />
            <Route path={ROUTES.register} element={<RegisterScreen />} />
            <Route path={ROUTES.leaderboard} element={<LeaderboardScreen />} />
            <Route path={ROUTES.howToPlay} element={<HowToPlayScreen />} />
            <Route path={ROUTES.selfcheck} element={<SelfCheckScreen />} />
            <Route path={ROUTES.layoutCheck} element={<LayoutCheckScreen />} />
            <Route path={ROUTES.artDemo} element={<ArtDemoScreen />} />

            {/* Logged-in players only. A logged-out visitor goes to /login and comes back. */}
            <Route element={<RequireAuth />}>
              <Route path={ROUTES.play}>
                <Route index element={<PlayScreen />} />
                <Route path="test-fight" element={<TestFightScreen />} />
                <Route path="*" element={<NotFoundScreen />} />
              </Route>
              <Route path={ROUTES.profile} element={<ProfileScreen />} />
            </Route>

            <Route path="*" element={<NotFoundScreen />} />
          </Routes>
        </main>
      </div>
    </AuthProvider>
  );
}
