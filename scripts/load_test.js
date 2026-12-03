// =============================================================================
// vExam — Load Test Script (k6) cho 100 -> 300 -> 500 máy thi đồng thời
// Tác giả: Nguyễn Huy Thông
// Cách chạy:
//   k6 run scripts/load_test.js
//   BASE_URL=http://192.168.1.10 k6 run scripts/load_test.js
// =============================================================================
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost';

export const options = {
  stages: [
    { duration: '20s', target: 100 },
    { duration: '30s', target: 300 },
    { duration: '30s', target: 500 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% request dưới 500ms
    http_req_failed: ['rate<0.01'],   // Tỷ lệ lỗi < 1%
  },
};

export default function () {
  const healthRes = http.get(`${BASE_URL}/api/health`);
  check(healthRes, {
    'health status 200': (r) => r.status === 200,
    'db & redis ok': (r) => r.json('status') === 'ok',
  });

  const sittingsRes = http.get(`${BASE_URL}/api/exam/auth/sittings`);
  check(sittingsRes, {
    'sittings status 200': (r) => r.status === 200,
  });

  sleep(1);
}
