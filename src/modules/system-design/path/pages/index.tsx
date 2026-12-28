import { Route, Routes } from 'react-router-dom';
import { DesignPage } from './DesignPage';
import { Gaps, MixedReview, MockPick, Resources } from './Extras';
import { PathHome } from './PathHome';
import { ReviewItem, UnitLoop } from './UnitLoop';
import { RateLessonPage } from './RateLessonPage';
import { PathNotFound } from './PathNotFound';

/** Nested routes under /system-design/path (lazy-loaded as one chunk). */
export default function PathRoutes() {
  return (
    <Routes>
      <Route index element={<PathHome />} />
      <Route path="u/:unitId" element={<UnitLoop />} />
      <Route path="rate-limiting/:id" element={<RateLessonPage />} />
      <Route path="review/:itemId" element={<ReviewItem />} />
      <Route path="design/:id" element={<DesignPage />} />
      <Route path="mixed" element={<MixedReview />} />
      <Route path="mock" element={<MockPick />} />
      <Route path="resources" element={<Resources />} />
      <Route path="gaps" element={<Gaps />} />
      <Route path="*" element={<PathNotFound />} />
    </Routes>
  );
}
