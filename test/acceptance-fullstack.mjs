#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnvFile(envPath) {
  const result = {};
  if (!fs.existsSync(envPath)) {
    return result;
  }
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

const envFile = loadEnvFile(path.resolve(__dirname, '../.env'));
const PORT = process.env.PORT || envFile.PORT || '4000';
const APP_BASE_URL = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API_BASE_URL = (process.env.API_BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const GRAPHQL_URL = process.env.GRAPHQL_URL || `${API_BASE_URL}/graphql`;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || envFile.ADMIN_EMAIL || 'admin@rapiergroup.com').trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || envFile.ADMIN_PASSWORD || 'MaxxAdmin2026!';

function decodeHtmlEntities(html) {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rdquo;/g, '”')
    .replace(/&ldquo;/g, '“')
    .replace(/&nbsp;/g, ' ');
}

async function fetchPage(routePath, expectedStatus = 200) {
  const url = `${APP_BASE_URL}${routePath}`;
  const res = await fetch(url, {
    headers: {
      'Cache-Control': 'no-cache',
    },
  });
  const html = await res.text();
  assert.equal(
    res.status,
    expectedStatus,
    `GET ${routePath}: expected HTTP ${expectedStatus}, got ${res.status}`
  );
  return {
    status: res.status,
    html,
    text: decodeHtmlEntities(html),
  };
}

async function gql(query, variables = {}, token = null) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });

  const body = await res.json();
  assert.equal(res.status, 200, `GraphQL HTTP ${res.status}: ${JSON.stringify(body)}`);
  assert.ok(
    !body.errors || body.errors.length === 0,
    `GraphQL errors: ${JSON.stringify(body.errors)}`
  );
  return body.data;
}

async function runTests() {
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });

  let firstSeededJob = null;

  test('Fetch baseline seeded job from GraphQL for route assertions', async () => {
    const data = await gql(`
      query SeededJobs {
        jobPostings(page: 1, pageSize: 10) {
          total
          items {
            id
            slug
            title
            department
            requirements
            benefits
          }
        }
      }
    `);
    assert.ok(data.jobPostings.total >= 4, 'Expected >= 4 seeded job postings');
    firstSeededJob = data.jobPostings.items[0];
    assert.ok(firstSeededJob?.slug, 'Expected first seeded job slug');
  });

  test('GET /news returns 200 with seeded articles and no backend-unavailable banner', async () => {
    const { text } = await fetchPage('/news', 200);
    assert.ok(text.includes('News & insights'), 'Expected News & insights heading');
    assert.equal(
      text.includes('News temporarily unavailable'),
      false,
      'Must not show backend-unavailable banner on /news'
    );
    assert.equal(
      text.includes('unable to connect to our content service'),
      false,
      'Must not show backend-unavailable error message on /news'
    );
    assert.ok(
      text.includes('Event technology should support the experience, not become it'),
      'Expected featured seeded article title on /news'
    );
    assert.ok(
      text.includes('Why event attendance is not the metric that matters most anymore'),
      'Expected seeded news listing article title on /news'
    );
  });

  test('GET /news/page/2 returns 200 with paginated seeded articles', async () => {
    const { text } = await fetchPage('/news/page/2', 200);
    assert.equal(
      text.includes('News temporarily unavailable'),
      false,
      'Must not show backend-unavailable notice on /news/page/2'
    );
    assert.ok(
      text.includes('Managing test drives at scale: a smarter event solution'),
      'Expected page 2 seeded article title'
    );
    assert.ok(
      text.includes('Introducing the new Rapiergroup website'),
      'Expected page 2 seeded article title'
    );
  });

  test('GET /news/event-technology-should-support-the-experience-not-become-it renders body, nextPost, and relatedPosts', async () => {
    const { text } = await fetchPage(
      '/news/event-technology-should-support-the-experience-not-become-it',
      200
    );
    assert.equal(text.includes('Article temporarily unavailable'), false);
    assert.ok(text.includes('Event technology should support the experience, not become it'));
    assert.ok(text.includes('Begin with the need'));
    assert.ok(text.includes('Design one connected journey'));
    assert.ok(text.includes('Next post'));
    assert.ok(text.includes('Recommended reading'));
  });

  test('GET /news/today-were-celebrating-global-exhibitions-day-2024-%F0%9F%8C%8E returns 200', async () => {
    const { text } = await fetchPage(
      '/news/today-were-celebrating-global-exhibitions-day-2024-%F0%9F%8C%8E',
      200
    );
    assert.equal(text.includes('Article temporarily unavailable'), false);
    assert.ok(text.includes('Global Exhibitions Day 2024'));
    assert.ok(text.includes('Previous post'));
    assert.ok(text.includes('Next post'));
    assert.ok(text.includes('Recommended reading'));
  });

  test('GET /careers returns 200 with seeded job postings and filter UI', async () => {
    assert.ok(firstSeededJob, 'Seeded job required');
    const { html, text } = await fetchPage('/careers', 200);
    assert.equal(text.includes('Careers temporarily unavailable'), false);
    assert.ok(text.includes('Careers at Rapiergroup'));
    assert.ok(html.includes('id="careers-search"'), 'Expected search input in Careers filter UI');
    assert.ok(html.includes('id="careers-department"'), 'Expected department select in Careers filter UI');
    assert.ok(
      html.includes('id="careers-employment-type"'),
      'Expected employment type select in Careers filter UI'
    );
    assert.ok(text.includes('All departments'));
    assert.ok(text.includes('All employment types'));
    assert.ok(text.includes(firstSeededJob.title), 'Expected seeded job title on /careers');
    assert.ok(
      html.includes(`/careers/${firstSeededJob.slug}`),
      'Expected seeded job link on /careers'
    );
  });

  test('GET /careers/<first-seeded-job-slug> returns 200 with requirements and benefits', async () => {
    assert.ok(firstSeededJob, 'Seeded job required');
    const { text } = await fetchPage(`/careers/${firstSeededJob.slug}`, 200);
    assert.equal(text.includes('Role details temporarily unavailable'), false);
    assert.ok(text.includes(firstSeededJob.title));
    assert.ok(text.includes('Role overview'));
    assert.ok(text.includes("What we're looking for"));
    assert.ok(text.includes('Benefits & perks'));
    if (firstSeededJob.requirements.length > 0) {
      assert.ok(text.includes(firstSeededJob.requirements[0]));
    }
    if (firstSeededJob.benefits.length > 0) {
      assert.ok(text.includes(firstSeededJob.benefits[0]));
    }
  });

  test('GET /work-with-us returns 200 with live vacancies wired from backend', async () => {
    assert.ok(firstSeededJob, 'Seeded job required');
    const { html, text } = await fetchPage('/work-with-us', 200);
    assert.equal(text.includes('Our live vacancies feed is temporarily unavailable'), false);
    assert.equal(text.includes('We don’t have any current vacancies'), false);
    assert.ok(text.includes('Our current vacancies'));
    assert.ok(text.includes('Explore all careers'));
    assert.ok(text.includes(firstSeededJob.title));
    assert.ok(html.includes(`/careers/${firstSeededJob.slug}`));
  });

  test('GET /admin returns 200 and renders admin portal shell', async () => {
    const { text } = await fetchPage('/admin', 200);
    assert.ok(text.includes('MAXX Admin') || text.includes('Admin Dashboard'));
    assert.ok(text.includes('Sign in') || text.includes('Verifying administrator session'));
  });

  test('End-to-end persistence: admin mutations appear immediately on SSR routes and clean up cleanly', async () => {
    const loginData = await gql(
      `mutation Login($input: LoginInput!) {
        login(input: $input) {
          accessToken
          user { id role }
        }
      }`,
      {
        input: {
          email: ADMIN_EMAIL,
          password: ADMIN_PASSWORD,
        },
      }
    );
    const token = loginData.login.accessToken;
    assert.ok(token);

    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newsTitle = `Fullstack E2E News ${uniqueSuffix}`;
    const newsSlug = `fullstack-e2e-news-${uniqueSuffix}`;
    const newsBodyText = `Fullstack E2E persistence body text ${uniqueSuffix}`;

    const jobTitle = `Fullstack E2E Engineer ${uniqueSuffix}`;
    const jobSlug = `fullstack-e2e-job-${uniqueSuffix}`;
    const jobSummary = `Fullstack E2E job summary ${uniqueSuffix}`;
    const jobRequirement = `Fullstack E2E requirement ${uniqueSuffix}`;
    const jobBenefit = `Fullstack E2E benefit ${uniqueSuffix}`;

    let createdNewsId = null;
    let createdJobId = null;

    try {
      const createdNewsData = await gql(
        `mutation CreateNews($input: CreateNewsPostInput!) {
          createNewsPost(input: $input) {
            id
            slug
            title
            status
          }
        }`,
        {
          input: {
            title: newsTitle,
            slug: newsSlug,
            badge: 'NEWS',
            excerpt: `Excerpt for ${uniqueSuffix}`,
            status: 'PUBLISHED',
            featured: false,
            publishedAt: new Date().toISOString(),
            body: [{ type: 'p', children: [newsBodyText] }],
          },
        },
        token
      );
      createdNewsId = createdNewsData.createNewsPost.id;

      const createdJobData = await gql(
        `mutation CreateJob($input: CreateJobPostingInput!) {
          createJobPosting(input: $input) {
            id
            slug
            title
            isActive
          }
        }`,
        {
          input: {
            title: jobTitle,
            slug: jobSlug,
            department: 'Event Technology',
            location: 'London, UK',
            employmentType: 'FULL_TIME',
            workplaceType: 'Hybrid',
            summary: jobSummary,
            description: `Full E2E role description ${uniqueSuffix}`,
            requirements: [jobRequirement],
            benefits: [jobBenefit],
            applyEmail: 'careers@rapiergroup.com',
            isActive: true,
            featured: true,
            publishedAt: new Date().toISOString(),
          },
        },
        token
      );
      createdJobId = createdJobData.createJobPosting.id;

      // Verify immediate SSR visibility via force-dynamic routes
      const newsIndex = await fetchPage('/news', 200);
      assert.ok(newsIndex.text.includes(newsTitle), 'Expected new published post on /news');
      assert.ok(newsIndex.html.includes(`/news/${newsSlug}`), 'Expected new post link on /news');

      const newsDetail = await fetchPage(`/news/${newsSlug}`, 200);
      assert.ok(newsDetail.text.includes(newsTitle), 'Expected title on /news/<slug>');
      assert.ok(newsDetail.text.includes(newsBodyText), 'Expected body text on /news/<slug>');

      const careersIndex = await fetchPage('/careers', 200);
      assert.ok(careersIndex.text.includes(jobTitle), 'Expected new active job on /careers');
      assert.ok(careersIndex.html.includes(`/careers/${jobSlug}`), 'Expected new job link on /careers');

      const careersDetail = await fetchPage(`/careers/${jobSlug}`, 200);
      assert.ok(careersDetail.text.includes(jobTitle), 'Expected job title on /careers/<slug>');
      assert.ok(careersDetail.text.includes(jobSummary), 'Expected job summary on /careers/<slug>');
      assert.ok(
        careersDetail.text.includes(jobRequirement),
        'Expected job requirement on /careers/<slug>'
      );
      assert.ok(careersDetail.text.includes(jobBenefit), 'Expected job benefit on /careers/<slug>');
    } finally {
      if (createdNewsId) {
        await gql(
          `mutation DeleteNews($id: ID!) { deleteNewsPost(id: $id) }`,
          { id: createdNewsId },
          token
        ).catch(() => {});
      }
      if (createdJobId) {
        await gql(
          `mutation DeleteJob($id: ID!) { deleteJobPosting(id: $id) }`,
          { id: createdJobId },
          token
        ).catch(() => {});
      }
    }

    // Confirm deleted routes return 404 after cleanup
    await fetchPage(`/news/${newsSlug}`, 404);
    await fetchPage(`/careers/${jobSlug}`, 404);
  });

  let passed = 0;
  let failed = 0;

  console.log(
    `Running full-stack acceptance tests against ${APP_BASE_URL} and ${GRAPHQL_URL}...`
  );
  for (const t of tests) {
    try {
      await t.fn();
      passed += 1;
      console.log(`PASS: ${t.name}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL: ${t.name}`);
      console.error(err instanceof Error ? err.stack || err.message : err);
    }
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
