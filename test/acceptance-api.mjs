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
const API_BASE_URL = (process.env.API_BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const GRAPHQL_URL = process.env.GRAPHQL_URL || `${API_BASE_URL}/graphql`;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || envFile.ADMIN_EMAIL || 'admin@rapiergroup.com').trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || envFile.ADMIN_PASSWORD || 'MaxxAdmin2026!';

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

  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { rawText: text };
  }

  return { status: res.status, body };
}

function assertGqlOk(res, label) {
  assert.equal(
    res.status,
    200,
    `${label}: expected HTTP 200, got ${res.status} (${JSON.stringify(res.body)})`
  );
  assert.ok(res.body && typeof res.body === 'object', `${label}: expected JSON response body`);
  assert.ok(
    !res.body.errors || res.body.errors.length === 0,
    `${label}: unexpected GraphQL errors: ${JSON.stringify(res.body.errors)}`
  );
  assert.ok(res.body.data, `${label}: expected response data`);
  return res.body.data;
}

function assertAuthFailure(res, operationName, label) {
  const errors = res.body?.errors;
  const hasHttp401 = res.status === 401;
  const hasGqlAuthError =
    Array.isArray(errors) &&
    errors.some((err) => {
      const code = err?.extensions?.code;
      const origStatus = err?.extensions?.originalError?.statusCode;
      const msg = String(err?.message || '');
      return (
        code === 'UNAUTHENTICATED' ||
        origStatus === 401 ||
        /unauthorized|unauthenticated/i.test(msg)
      );
    });

  assert.ok(
    hasHttp401 || hasGqlAuthError,
    `${label}: expected UNAUTHENTICATED/401 error, got status=${res.status}, body=${JSON.stringify(res.body)}`
  );
  assert.equal(
    res.body?.data?.[operationName] ?? null,
    null,
    `${label}: expected data.${operationName} to be null on auth failure`
  );
}

const NEWS_POST_FIELDS = `
  id
  slug
  title
  metaTitle
  metaDescription
  badge
  category
  tags
  author
  coverImage
  excerpt
  body
  publishedAt
  dateFormatted
  status
  featured
  relatedSlugs
  createdAt
  updatedAt
  prevPost {
    slug
    title
  }
  nextPost {
    slug
    title
  }
  relatedPosts {
    id
    slug
    title
    badge
    dateFormatted
    coverImage
    publishedAt
  }
`;

const JOB_POSTING_FIELDS = `
  id
  slug
  title
  department
  location
  employmentType
  workplaceType
  salaryRange
  summary
  description
  requirements
  benefits
  applyUrl
  applyEmail
  isActive
  featured
  publishedAt
  closingDate
  createdAt
  updatedAt
`;

async function runTests() {
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });

  let adminToken = '';
  let firstSeededJob = null;
  let initialActiveJobsCount = 0;

  test('GET /health returns 200 with status ok and database connected', async () => {
    const res = await fetch(`${API_BASE_URL}/health`);
    assert.equal(res.status, 200, `Expected 200 from /health, got ${res.status}`);
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.database, 'connected');
    assert.ok(typeof data.timestamp === 'string' && !Number.isNaN(Date.parse(data.timestamp)));
  });

  test('Unauthenticated admin queries and write mutations fail with UNAUTHENTICATED / 401', async () => {
    const adminNewsRes = await gql(
      `query { adminNewsPosts(page: 1, pageSize: 5) { total } }`
    );
    assertAuthFailure(adminNewsRes, 'adminNewsPosts', 'unauthenticated adminNewsPosts');

    const adminJobsRes = await gql(
      `query { adminJobPostings(page: 1, pageSize: 5) { total } }`
    );
    assertAuthFailure(adminJobsRes, 'adminJobPostings', 'unauthenticated adminJobPostings');

    const meRes = await gql(`query { me { id email role } }`);
    assertAuthFailure(meRes, 'me', 'unauthenticated me');

    const createNewsRes = await gql(
      `mutation CreateNews($input: CreateNewsPostInput!) {
        createNewsPost(input: $input) { id slug }
      }`,
      {
        input: {
          title: 'Unauthorized News Test',
          body: [{ type: 'p', children: ['Should fail'] }],
        },
      }
    );
    assertAuthFailure(createNewsRes, 'createNewsPost', 'unauthenticated createNewsPost');

    const createJobRes = await gql(
      `mutation CreateJob($input: CreateJobPostingInput!) {
        createJobPosting(input: $input) { id slug }
      }`,
      {
        input: {
          title: 'Unauthorized Job Test',
          department: 'Engineering',
          location: 'London',
          employmentType: 'FULL_TIME',
          summary: 'Should fail',
          description: 'Should fail',
        },
      }
    );
    assertAuthFailure(createJobRes, 'createJobPosting', 'unauthenticated createJobPosting');
  });

  test('Admin login returns JWT and me query returns ADMIN without passwordHash', async () => {
    const loginRes = await gql(
      `mutation Login($input: LoginInput!) {
        login(input: $input) {
          accessToken
          user {
            id
            email
            name
            role
          }
        }
      }`,
      {
        input: {
          email: ADMIN_EMAIL,
          password: ADMIN_PASSWORD,
        },
      }
    );

    const loginData = assertGqlOk(loginRes, 'login');
    assert.ok(
      typeof loginData.login.accessToken === 'string' && loginData.login.accessToken.length > 20,
      'Expected non-empty JWT accessToken'
    );
    assert.equal(loginData.login.user.role, 'ADMIN');
    assert.equal(loginData.login.user.email, ADMIN_EMAIL.toLowerCase());
    assert.equal('passwordHash' in loginData.login.user, false);

    adminToken = loginData.login.accessToken;

    const meRes = await gql(
      `query Me {
        me {
          id
          email
          name
          role
        }
      }`,
      {},
      adminToken
    );

    const meData = assertGqlOk(meRes, 'me');
    assert.equal(meData.me.role, 'ADMIN');
    assert.equal(meData.me.email, ADMIN_EMAIL.toLowerCase());
    assert.ok(typeof meData.me.id === 'string' && meData.me.id.length > 0);
    assert.equal('passwordHash' in meData.me, false);
  });

  test('Seeded News queries return 190 posts, featured article, categories, and emoji slug support', async () => {
    const listRes = await gql(
      `query NewsPosts($page: Int, $pageSize: Int) {
        newsPosts(page: $page, pageSize: $pageSize) {
          total
          page
          pageSize
          totalPages
          hasNextPage
          hasPrevPage
          items {
            ${NEWS_POST_FIELDS}
          }
        }
      }`,
      { page: 1, pageSize: 6 }
    );
    const listData = assertGqlOk(listRes, 'newsPosts(1, 6)').newsPosts;
    assert.equal(listData.total, 190, `Expected 190 seeded news posts, got ${listData.total}`);
    assert.equal(listData.page, 1);
    assert.equal(listData.pageSize, 6);
    assert.equal(listData.totalPages, Math.ceil(190 / 6));
    assert.equal(listData.hasNextPage, true);
    assert.equal(listData.hasPrevPage, false);
    assert.equal(listData.items.length, 6);
    for (const item of listData.items) {
      assert.equal(item.status, 'PUBLISHED');
      assert.ok(Array.isArray(item.relatedPosts), 'relatedPosts must always be a non-null array');
    }

    const featuredRes = await gql(
      `query FeaturedNewsPost {
        featuredNewsPost {
          ${NEWS_POST_FIELDS}
        }
      }`
    );
    const featured = assertGqlOk(featuredRes, 'featuredNewsPost').featuredNewsPost;
    assert.ok(featured, 'Expected featuredNewsPost to be non-null');
    assert.equal(featured.slug, 'event-technology-should-support-the-experience-not-become-it');
    assert.equal(featured.title, 'Event technology should support the experience, not become it');
    assert.equal(featured.status, 'PUBLISHED');
    assert.equal(featured.featured, true);
    assert.ok(Array.isArray(featured.relatedPosts));

    const categoriesRes = await gql(`query { newsCategories }`);
    const categories = assertGqlOk(categoriesRes, 'newsCategories').newsCategories;
    for (const expected of ['INSIGHT', 'NEWS', 'PRESS RELEASES', 'AWARDS']) {
      assert.ok(
        categories.includes(expected),
        `Expected newsCategories to include "${expected}", got ${JSON.stringify(categories)}`
      );
    }

    const normalRes = await gql(
      `query NewsPost($slug: String!) {
        newsPost(slug: $slug) {
          ${NEWS_POST_FIELDS}
        }
      }`,
      { slug: 'event-technology-should-support-the-experience-not-become-it' }
    );
    const normalPost = assertGqlOk(normalRes, 'newsPost(normal)').newsPost;
    assert.ok(normalPost, 'Expected normal slug newsPost to be found');
    assert.equal(normalPost.status, 'PUBLISHED');
    assert.ok(Array.isArray(normalPost.body) && normalPost.body.length > 0);
    assert.ok(normalPost.nextPost && normalPost.nextPost.slug, 'Expected nextPost on newest article');
    assert.ok(
      Array.isArray(normalPost.relatedPosts) && normalPost.relatedPosts.length > 0,
      'Expected non-empty relatedPosts on normal article'
    );

    const encodedEmojiSlug = 'today-were-celebrating-global-exhibitions-day-2024-%F0%9F%8C%8E';
    const emojiRes = await gql(
      `query NewsPost($slug: String!) {
        newsPost(slug: $slug) {
          ${NEWS_POST_FIELDS}
        }
      }`,
      { slug: encodedEmojiSlug }
    );
    const emojiPost = assertGqlOk(emojiRes, 'newsPost(encoded emoji)').newsPost;
    assert.ok(emojiPost, 'Expected URL-encoded emoji slug newsPost to be found');
    assert.equal(emojiPost.slug, 'today-were-celebrating-global-exhibitions-day-2024-🌎');
    assert.equal(emojiPost.status, 'PUBLISHED');
    assert.ok(emojiPost.prevPost && emojiPost.prevPost.slug && emojiPost.prevPost.title);
    assert.ok(emojiPost.nextPost && emojiPost.nextPost.slug && emojiPost.nextPost.title);
    assert.ok(
      Array.isArray(emojiPost.relatedPosts) && emojiPost.relatedPosts.length > 0,
      'Expected non-empty relatedPosts on emoji article'
    );

    // Verify prevPost, nextPost, and relatedPosts resolve as PUBLISHED public posts
    for (const ref of [emojiPost.prevPost, emojiPost.nextPost, emojiPost.relatedPosts[0]]) {
      const refRes = await gql(
        `query VerifyRef($slug: String!) {
          newsPost(slug: $slug) {
            slug
            status
          }
        }`,
        { slug: ref.slug }
      );
      const refPost = assertGqlOk(refRes, `newsPost(${ref.slug})`).newsPost;
      assert.ok(refPost, `Expected referenced post ${ref.slug} to be publicly accessible`);
      assert.equal(refPost.status, 'PUBLISHED');
    }
  });

  test('Seeded Careers queries return >= 4 active jobs and support filtering & detail lookup', async () => {
    const jobsRes = await gql(
      `query JobPostings($page: Int, $pageSize: Int) {
        jobPostings(page: $page, pageSize: $pageSize) {
          total
          page
          pageSize
          totalPages
          items {
            ${JOB_POSTING_FIELDS}
          }
        }
      }`,
      { page: 1, pageSize: 50 }
    );
    const jobsData = assertGqlOk(jobsRes, 'jobPostings').jobPostings;
    assert.ok(jobsData.total >= 4, `Expected total >= 4 active jobs, got ${jobsData.total}`);
    assert.ok(jobsData.items.length >= 4);
    for (const job of jobsData.items) {
      assert.equal(job.isActive, true);
    }

    firstSeededJob = jobsData.items[0];
    initialActiveJobsCount = jobsData.total;

    const deptsRes = await gql(`query { jobDepartments }`);
    const departments = assertGqlOk(deptsRes, 'jobDepartments').jobDepartments;
    assert.ok(Array.isArray(departments) && departments.length >= 1);
    assert.ok(departments.includes(firstSeededJob.department));

    const byTypeRes = await gql(
      `query FilterByType($employmentType: EmploymentType) {
        jobPostings(employmentType: $employmentType, page: 1, pageSize: 50) {
          total
          items {
            id
            slug
            employmentType
            isActive
          }
        }
      }`,
      { employmentType: firstSeededJob.employmentType }
    );
    const byType = assertGqlOk(byTypeRes, 'jobPostings(employmentType)').jobPostings;
    assert.ok(byType.items.length >= 1);
    for (const job of byType.items) {
      assert.equal(job.employmentType, firstSeededJob.employmentType);
      assert.equal(job.isActive, true);
    }

    const byDeptRes = await gql(
      `query FilterByDept($department: String) {
        jobPostings(department: $department, page: 1, pageSize: 50) {
          total
          items {
            id
            slug
            department
            isActive
          }
        }
      }`,
      { department: firstSeededJob.department }
    );
    const byDept = assertGqlOk(byDeptRes, 'jobPostings(department)').jobPostings;
    assert.ok(byDept.items.length >= 1);
    for (const job of byDept.items) {
      assert.equal(job.department, firstSeededJob.department);
      assert.equal(job.isActive, true);
    }

    const detailRes = await gql(
      `query JobPosting($slug: String!) {
        jobPosting(slug: $slug) {
          ${JOB_POSTING_FIELDS}
        }
      }`,
      { slug: firstSeededJob.slug }
    );
    const detail = assertGqlOk(detailRes, 'jobPosting(slug)').jobPosting;
    assert.ok(detail, 'Expected jobPosting(slug) to return seeded job');
    assert.equal(detail.id, firstSeededJob.id);
    assert.equal(detail.title, firstSeededJob.title);
    assert.ok(detail.requirements.length > 0);
    assert.ok(detail.benefits.length > 0);
  });

  test('Authenticated News CRUD lifecycle (DRAFT -> PUBLISHED -> delete) keeps DB at 190', async () => {
    assert.ok(adminToken, 'Admin token required');
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const slug = `acceptance-api-news-${uniqueSuffix}`;
    let createdId = null;

    try {
      const createRes = await gql(
        `mutation CreateNewsPost($input: CreateNewsPostInput!) {
          createNewsPost(input: $input) {
            ${NEWS_POST_FIELDS}
          }
        }`,
        {
          input: {
            title: `Acceptance API News ${uniqueSuffix}`,
            slug,
            badge: 'NEWS',
            excerpt: 'Temporary API acceptance test article.',
            coverImage: '',
            status: 'DRAFT',
            body: [
              { type: 'p', children: ['API acceptance test paragraph content.'] },
            ],
          },
        },
        adminToken
      );

      const created = assertGqlOk(createRes, 'createNewsPost(DRAFT)').createNewsPost;
      createdId = created.id;
      assert.equal(created.slug, slug);
      assert.equal(created.status, 'DRAFT');
      assert.equal(created.coverImage, null, 'Empty coverImage string should normalize to null');
      assert.ok(Array.isArray(created.relatedPosts));

      // Verify DRAFT is hidden from public queries
      const pubSearchDraftRes = await gql(
        `query SearchDraft($search: String) {
          newsPosts(search: $search, page: 1, pageSize: 10) {
            total
            items { id slug }
          }
        }`,
        { search: uniqueSuffix }
      );
      const pubSearchDraft = assertGqlOk(pubSearchDraftRes, 'public newsPosts(DRAFT)').newsPosts;
      assert.equal(pubSearchDraft.total, 0, 'DRAFT post must not appear in public newsPosts');

      const pubBySlugDraftRes = await gql(
        `query BySlugDraft($slug: String!) {
          newsPost(slug: $slug) { id slug }
        }`,
        { slug }
      );
      assert.equal(
        assertGqlOk(pubBySlugDraftRes, 'public newsPost(DRAFT)').newsPost,
        null,
        'DRAFT post must return null from public newsPost'
      );

      // Verify visible in adminNewsPosts
      const adminSearchRes = await gql(
        `query AdminNewsSearch($search: String) {
          adminNewsPosts(search: $search, page: 1, pageSize: 10) {
            total
            items { id slug status }
          }
        }`,
        { search: uniqueSuffix },
        adminToken
      );
      const adminSearch = assertGqlOk(adminSearchRes, 'adminNewsPosts(DRAFT)').adminNewsPosts;
      assert.equal(adminSearch.total, 1);
      assert.equal(adminSearch.items[0].id, createdId);

      // Update to PUBLISHED
      const updatedTitle = `Acceptance API News Published ${uniqueSuffix}`;
      const updateRes = await gql(
        `mutation UpdateNewsPost($id: ID!, $input: UpdateNewsPostInput!) {
          updateNewsPost(id: $id, input: $input) {
            ${NEWS_POST_FIELDS}
          }
        }`,
        {
          id: createdId,
          input: {
            title: updatedTitle,
            status: 'PUBLISHED',
          },
        },
        adminToken
      );
      const updated = assertGqlOk(updateRes, 'updateNewsPost(PUBLISHED)').updateNewsPost;
      assert.equal(updated.status, 'PUBLISHED');
      assert.equal(updated.title, updatedTitle);
      assert.ok(Array.isArray(updated.relatedPosts));

      // Verify now visible in public queries
      const pubSearchPubRes = await gql(
        `query SearchPub($search: String) {
          newsPosts(search: $search, page: 1, pageSize: 10) {
            total
            items { id slug title status }
          }
        }`,
        { search: uniqueSuffix }
      );
      const pubSearchPub = assertGqlOk(pubSearchPubRes, 'public newsPosts(PUBLISHED)').newsPosts;
      assert.equal(pubSearchPub.total, 1);
      assert.equal(pubSearchPub.items[0].title, updatedTitle);

      const pubBySlugPubRes = await gql(
        `query BySlugPub($slug: String!) {
          newsPost(slug: $slug) {
            ${NEWS_POST_FIELDS}
          }
        }`,
        { slug }
      );
      const pubPost = assertGqlOk(pubBySlugPubRes, 'public newsPost(PUBLISHED)').newsPost;
      assert.ok(pubPost);
      assert.equal(pubPost.id, createdId);
      assert.equal(pubPost.status, 'PUBLISHED');
      assert.ok(Array.isArray(pubPost.relatedPosts));

      // Delete
      const delRes = await gql(
        `mutation DeleteNewsPost($id: ID!) {
          deleteNewsPost(id: $id)
        }`,
        { id: createdId },
        adminToken
      );
      assert.equal(assertGqlOk(delRes, 'deleteNewsPost').deleteNewsPost, true);
      createdId = null;

      // Verify deleted and seeded count restored
      const afterDelRes = await gql(
        `query AfterDelete($slug: String!) {
          newsPost(slug: $slug) { id }
          newsPosts(page: 1, pageSize: 6) { total }
        }`,
        { slug }
      );
      const afterDel = assertGqlOk(afterDelRes, 'after deleteNewsPost');
      assert.equal(afterDel.newsPost, null);
      assert.equal(afterDel.newsPosts.total, 190);
    } finally {
      if (createdId) {
        await gql(
          `mutation CleanupNews($id: ID!) { deleteNewsPost(id: $id) }`,
          { id: createdId },
          adminToken
        ).catch(() => {});
      }
    }
  });

  test('Authenticated Careers CRUD lifecycle (empty applyUrl normalization -> deactivate -> delete)', async () => {
    assert.ok(adminToken, 'Admin token required');
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const slug = `acceptance-api-job-${uniqueSuffix}`;
    let createdId = null;

    try {
      const createRes = await gql(
        `mutation CreateJobPosting($input: CreateJobPostingInput!) {
          createJobPosting(input: $input) {
            ${JOB_POSTING_FIELDS}
          }
        }`,
        {
          input: {
            title: `Acceptance API Role ${uniqueSuffix}`,
            slug,
            department: 'Event Technology',
            location: 'London, UK',
            employmentType: 'CONTRACT',
            workplaceType: 'Hybrid',
            salaryRange: '',
            summary: 'Temporary API acceptance test job posting.',
            description: 'Full description for acceptance test role.',
            requirements: ['Node 22 experience', 'GraphQL testing'],
            benefits: ['Flexible working'],
            applyUrl: '',
            applyEmail: 'careers@rapiergroup.com',
            isActive: true,
            featured: false,
          },
        },
        adminToken
      );

      const created = assertGqlOk(createRes, 'createJobPosting').createJobPosting;
      createdId = created.id;
      assert.equal(created.slug, slug);
      assert.equal(created.isActive, true);
      assert.equal(created.applyUrl, null, 'Blank applyUrl should normalize to null');
      assert.equal(created.salaryRange, null, 'Blank salaryRange should normalize to null');
      assert.equal(created.applyEmail, 'careers@rapiergroup.com');

      // Verify visible in public jobPostings and jobPosting(slug)
      const pubListRes = await gql(
        `query SearchJob($search: String) {
          jobPostings(search: $search, page: 1, pageSize: 10) {
            total
            items { id slug title isActive }
          }
        }`,
        { search: uniqueSuffix }
      );
      const pubList = assertGqlOk(pubListRes, 'public jobPostings(active)').jobPostings;
      assert.equal(pubList.total, 1);
      assert.equal(pubList.items[0].id, createdId);

      const pubDetailRes = await gql(
        `query DetailJob($slug: String!) {
          jobPosting(slug: $slug) { id slug isActive }
        }`,
        { slug }
      );
      const pubDetail = assertGqlOk(pubDetailRes, 'public jobPosting(active)').jobPosting;
      assert.ok(pubDetail);
      assert.equal(pubDetail.id, createdId);

      // Deactivate
      const updateRes = await gql(
        `mutation UpdateJob($id: ID!, $input: UpdateJobPostingInput!) {
          updateJobPosting(id: $id, input: $input) {
            ${JOB_POSTING_FIELDS}
          }
        }`,
        {
          id: createdId,
          input: { isActive: false },
        },
        adminToken
      );
      const updated = assertGqlOk(updateRes, 'updateJobPosting(isActive: false)').updateJobPosting;
      assert.equal(updated.isActive, false);

      // Verify hidden from public queries
      const pubAfterDeactivate = await gql(
        `query PubAfterDeactivate($search: String, $slug: String!) {
          jobPostings(search: $search, page: 1, pageSize: 10) { total }
          jobPosting(slug: $slug) { id }
        }`,
        { search: uniqueSuffix, slug }
      );
      const pubAfter = assertGqlOk(pubAfterDeactivate, 'public job queries after deactivate');
      assert.equal(pubAfter.jobPostings.total, 0);
      assert.equal(pubAfter.jobPosting, null);

      // Verify still visible in adminJobPostings
      const adminListRes = await gql(
        `query AdminJobs($search: String) {
          adminJobPostings(search: $search, page: 1, pageSize: 10) {
            total
            items { id isActive }
          }
        }`,
        { search: uniqueSuffix },
        adminToken
      );
      const adminList = assertGqlOk(adminListRes, 'adminJobPostings(inactive)').adminJobPostings;
      assert.equal(adminList.total, 1);
      assert.equal(adminList.items[0].isActive, false);

      // Delete
      const delRes = await gql(
        `mutation DeleteJob($id: ID!) {
          deleteJobPosting(id: $id)
        }`,
        { id: createdId },
        adminToken
      );
      assert.equal(assertGqlOk(delRes, 'deleteJobPosting').deleteJobPosting, true);
      createdId = null;

      // Verify deleted and count restored
      const finalRes = await gql(
        `query FinalJobs {
          jobPostings(page: 1, pageSize: 50) { total }
        }`
      );
      const finalJobs = assertGqlOk(finalRes, 'final jobPostings').jobPostings;
      assert.equal(finalJobs.total, initialActiveJobsCount);
    } finally {
      if (createdId) {
        await gql(
          `mutation CleanupJob($id: ID!) { deleteJobPosting(id: $id) }`,
          { id: createdId },
          adminToken
        ).catch(() => {});
      }
    }
  });

  let passed = 0;
  let failed = 0;

  console.log(`Running API acceptance tests against ${GRAPHQL_URL}...`);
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
