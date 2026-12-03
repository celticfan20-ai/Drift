import { navigate } from '../../lib/router.js'

// Placeholder: the panorama viewer (PanoramaViewer.js) is written but there is
// no NASA imagery to show yet.
export default function ViewMode({ placeId }) {
  return (
    <div className="home">
      <button className="home-card" onClick={() => navigate('/')}>‹ Home</button>
      <div className="home-line">{placeId}: imagery not added yet.</div>
    </div>
  )
}
