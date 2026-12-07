'use client';

export default function RegionSwitcher({ regions = [], activeRegionCode, onSelectRegion }) {
  if (!Array.isArray(regions) || regions.length <= 1) {
    return null;
  }

  const compact = regions.length >= 3;

  return (
    <div className="px-5 pb-3">
      <div
        role="group"
        aria-label="Pilih wilayah layanan"
        className="grid gap-1 rounded-pill border border-border bg-subtle p-1"
        style={{ gridTemplateColumns: `repeat(${regions.length}, minmax(0, 1fr))` }}
      >
        {regions.map((region) => {
          const active = region.code === activeRegionCode;
          return (
            <button
              key={region.code}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectRegion(region.code)}
              className={`min-h-[44px] truncate rounded-pill font-semibold transition-colors lg:min-h-[34px] ${
                compact ? 'px-1.5 text-[11px]' : 'px-2.5 text-[12px]'
              } ${
                active
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {region.name}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-label">
        {activeRegionCode === 'jabodetabek'
          ? 'Jabodetabek, Jawa Barat, & Yogyakarta–Solo terhubung lintas Pulau Jawa · tombol di atas memfokuskan peta & daftar halte'
          : 'Yogyakarta–Solo terhubung dengan Jabodetabek & Jawa Barat via KA Lodaya & KA Fajar Utama · tombol di atas memfokuskan peta'}
      </p>
    </div>
  );
}
