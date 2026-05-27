import http from 'k6/http';
import { sleep, check } from 'k6';

// k6 options
export const options = {
  stages: [
    { duration: '5s', target: 5 },  // Ramp up to 5 concurrent users
    { duration: '10s', target: 10 }, // Stay at 10 users for 10s
    { duration: '5s', target: 0 },  // Ramp down to 0
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],   // Error rate should be less than 1%
    http_req_duration: ['p(95)<200'], // 95% of requests should complete under 200ms
  },
};

const BASE_URL = 'http://localhost:8000/api';

export default function () {
  // 1. Hit Guest list (simulate reading directory/list)
  const resGuests = http.get(`${BASE_URL}/guests?branch_id=00000000-0000-0000-0000-000000000002`);
  check(resGuests, {
    'guests status is 200': (r) => r.status === 200,
    'guests response time < 200ms': (r) => r.timings.duration < 200,
  });

  sleep(1); // Wait 1s between iterations
}
