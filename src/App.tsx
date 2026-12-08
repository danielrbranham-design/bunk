import { Navigate, Route, Routes } from 'react-router'
import Home from './screens/Home.tsx'
import PlaySetup from './screens/PlaySetup.tsx'
import PlayBid from './screens/PlayBid.tsx'
import PlayResult from './screens/PlayResult.tsx'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {/* M1: pass-the-phone prototype, everything stays on this phone */}
      <Route path="/play/setup" element={<PlaySetup />} />
      <Route path="/play/bid" element={<PlayBid />} />
      <Route path="/play/result" element={<PlayResult />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
