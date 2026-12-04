import LiveStats from './LiveStats';
import cyberArenaHero from '../../../assets/cyber-arena-hero.jpg';

export default function ShowcaseVisuals() {
  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-end">
      {/* Hero Background Image (Full-bleed) */}
      <img
        alt="Không gian phòng máy Cyber Gaming và Esports Arena hiện đại với ánh sáng cyan chuyên nghiệp"
        className="absolute inset-0 z-0 w-full h-full object-cover object-center"
        src={cyberArenaHero}
      />

      {/* Bottom Dark Gradient Overlay */}
      <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#070B19]/95 via-[#070B19]/30 to-transparent pointer-events-none"></div>

      {/* Single High-Contrast Dark Glassmorphism Card */}
      <div className="relative z-10 p-8">
        <LiveStats />
      </div>
    </div>
  );
}
