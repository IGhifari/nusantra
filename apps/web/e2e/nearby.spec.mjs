import { test, expect } from '@playwright/test';

test.describe('Phase 14.2: Multi-Region Nearby Lookup (Single Request)', () => {
  test('Lokasi saya sebagai asal mengirim tepat 1 permintaan multi-region dan memilih titik terdekat', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: -6.175392, longitude: 106.827153 });

    const nearbyRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/stops/nearby')) {
        nearbyRequests.push(new URL(req.url()));
      }
    });

    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Gunakan lokasi saya saat ini sebagai titik asal' })).toBeVisible();

    await page.getByRole('button', { name: 'Gunakan lokasi saya saat ini sebagai titik asal' }).click();

    await expect(page.getByText(/Titik asal otomatis:/)).toBeVisible({ timeout: 10000 });
    expect(nearbyRequests).toHaveLength(1);
    const params = nearbyRequests[0].searchParams;
    expect(params.get('region')).toBeNull();
    expect((params.get('regions') || '').split(',').filter(Boolean)).toHaveLength(24);
    expect(params.get('radius')).toBe('5000');
  });

  test('penolakan izin geolokasi menampilkan pesan ramah tanpa memanggil /api/stops/nearby', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: (_success, error) => {
            error({ code: 1, message: 'User denied Geolocation' });
          },
        },
      });
    });

    const nearbyRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/stops/nearby')) {
        nearbyRequests.push(req.url());
      }
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Gunakan lokasi saya saat ini sebagai titik asal' }).click();

    await expect(
      page.getByText('Izin lokasi ditolak atau posisi tidak dapat dideteksi.')
    ).toBeVisible({ timeout: 5000 });
    expect(nearbyRequests).toHaveLength(0);
  });
});
