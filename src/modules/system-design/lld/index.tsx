import { Route, Routes } from 'react-router-dom';
import { LldHome } from './pages/LldHome';
import { ProblemPage } from './pages/ProblemPage';
import { UmlPage } from './pages/UmlPage';
import { SolidPage } from './pages/SolidPage';
import { PatternsPage, PatternDetail } from './pages/PatternsPage';
import { ConcurrencyPage } from './pages/ConcurrencyPage';
import { LldReview } from './pages/LldReview';
import { LldNotFound } from './ui/LldNotFound';

export default function LldTrack() {
  return (
    <Routes>
      <Route index element={<LldHome />} />
      <Route path="uml" element={<UmlPage />} />
      <Route path="solid" element={<SolidPage />} />
      <Route path="solid/:id" element={<SolidPage />} />
      <Route path="patterns" element={<PatternsPage />} />
      <Route path="patterns/:id" element={<PatternDetail />} />
      <Route path="concurrency" element={<ConcurrencyPage />} />
      <Route path="review" element={<LldReview />} />
      <Route path="p/:id" element={<ProblemPage />} />
      <Route path="p/:id/:mode" element={<ProblemPage />} />
      <Route path="*" element={<LldNotFound />} />
    </Routes>
  );
}
