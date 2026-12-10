#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');
const APP_ROOT = path.resolve(SERVER_ROOT, '../maxx-app');

const require = createRequire(path.join(SERVER_ROOT, 'package.json'));
require('reflect-metadata');
const ts = require('typescript');
const { ValidationPipe } = require('@nestjs/common');

const moduleCache = new Map();

function loadTsFile(filePath, stubs = {}) {
  const absPath = path.resolve(filePath);
  if (moduleCache.has(absPath)) {
    return moduleCache.get(absPath).exports;
  }

  const source = fs.readFileSync(absPath, 'utf-8');
  const transpiled = ts.transpileModule(source, {
    fileName: absPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
    },
  }).outputText;

  const mod = { exports: {} };
  moduleCache.set(absPath, mod);

  const localRequire = (specifier) => {
    if (Object.prototype.hasOwnProperty.call(stubs, specifier)) {
      return stubs[specifier];
    }
    if (specifier.startsWith('@/')) {
      const rel = specifier.slice(2);
      const candidates = [
        path.join(APP_ROOT, 'src', `${rel}.ts`),
        path.join(APP_ROOT, 'src', `${rel}.tsx`),
        path.join(APP_ROOT, 'src', rel, 'index.ts'),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
          return loadTsFile(candidate, stubs);
        }
      }
    }
    if (specifier.startsWith('.')) {
      const base = path.resolve(path.dirname(absPath), specifier);
      const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          if (candidate.endsWith('.ts') || candidate.endsWith('.tsx')) {
            return loadTsFile(candidate, stubs);
          }
          return require(candidate);
        }
      }
    }
    return require(specifier);
  };

  const wrapped = new vm.Script(
    `(function(exports, require, module, __filename, __dirname) {\n${transpiled}\n})`,
    { filename: absPath }
  );
  const fn = wrapped.runInThisContext();
  fn(mod.exports, localRequire, mod, absPath, path.dirname(absPath));
  return mod.exports;
}

const { resolveCorsConfig } = loadTsFile(path.join(SERVER_ROOT, 'src/main.ts'), {
  './app.module': { AppModule: class MockAppModule {} },
});
const { CreateNewsPostInput, UpdateNewsPostInput } = loadTsFile(
  path.join(SERVER_ROOT, 'src/news/news.inputs.ts')
);
const { CreateJobPostingInput, UpdateJobPostingInput } = loadTsFile(
  path.join(SERVER_ROOT, 'src/careers/careers.inputs.ts')
);
const { LoginInput } = loadTsFile(
  path.join(SERVER_ROOT, 'src/auth/auth.types.ts')
);

const frontendStubs = {
  react: {
    default: { createElement: () => null },
    useMemo: (fn) => fn(),
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
  },
  '@/components/RichText': {
    default: () => null,
  },
};

const { checkVisualCompatibility } = loadTsFile(
  path.join(APP_ROOT, 'src/components/admin/AdminRichBodyEditor.tsx'),
  frontendStubs
);
const adminApi = loadTsFile(path.join(APP_ROOT, 'src/lib/admin-api.ts'), frontendStubs);
const publicApi = loadTsFile(path.join(APP_ROOT, 'src/lib/api.ts'), frontendStubs);
const graphqlClient = loadTsFile(path.join(APP_ROOT, 'src/lib/graphql.ts'), frontendStubs);

const validationPipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  forbidNonWhitelisted: true,
});

async function expectValid(metatype, payload, label) {
  try {
    return await validationPipe.transform(payload, { type: 'body', metatype });
  } catch (err) {
    const detail = err?.getResponse ? JSON.stringify(err.getResponse()) : err?.message;
    assert.fail(`${label}: expected validation to pass, but failed with ${detail}`);
  }
}

async function expectInvalid(metatype, payload, label) {
  let passed = false;
  try {
    await validationPipe.transform(payload, { type: 'body', metatype });
    passed = true;
  } catch {
    return;
  }
  if (passed) {
    assert.fail(`${label}: expected ValidationPipe to reject payload ${JSON.stringify(payload)}`);
  }
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('All 190 articles in news.json pass CreateNewsPostInput (IsRichNodeArray) & metadata invariants', async () => {
  const newsPath = path.join(APP_ROOT, 'src/data/news.json');
  const articles = JSON.parse(fs.readFileSync(newsPath, 'utf-8'));
  assert.equal(articles.length, 190, `Expected 190 articles in news.json, found ${articles.length}`);

  const seenSlugs = new Set();
  for (let i = 0; i < articles.length; i += 1) {
    const article = articles[i];
    assert.ok(typeof article.slug === 'string' && article.slug.trim().length > 0, `Article[${i}] missing slug`);
    assert.equal(seenSlugs.has(article.slug), false, `Duplicate slug "${article.slug}"`);
    seenSlugs.add(article.slug);

    assert.ok(typeof article.title === 'string' && article.title.trim().length >= 2, `Article "${article.slug}" invalid title`);
    assert.ok(article.dateIso && !Number.isNaN(Date.parse(article.dateIso)), `Article "${article.slug}" invalid dateIso`);
    assert.ok(Array.isArray(article.body) && article.body.length > 0, `Article "${article.slug}" must have non-empty body`);

    // Verify full DTO validation passes if an admin edits & saves back any seeded article
    await expectValid(
      CreateNewsPostInput,
      {
        title: article.title,
        slug: article.slug,
        metaTitle: article.metaTitle || article.title,
        metaDescription: article.description || article.excerpt || '',
        badge: article.badge || 'NEWS',
        category: article.badge || 'NEWS',
        coverImage: article.image || '',
        excerpt: article.excerpt || '',
        publishedAt: article.dateIso,
        dateFormatted: article.dateFormatted || '',
        body: article.body,
      },
      `CreateNewsPostInput(news.json[${i}]: ${article.slug})`
    );
  }
});

test('All 190 articles work with AdminRichBodyEditor checkVisualCompatibility without errors or data loss', () => {
  const newsPath = path.join(APP_ROOT, 'src/data/news.json');
  const articles = JSON.parse(fs.readFileSync(newsPath, 'utf-8'));

  let compatibleCount = 0;
  let incompatibleCount = 0;

  for (const article of articles) {
    const result = checkVisualCompatibility(article.body);
    assert.equal(typeof result.compatible, 'boolean');
    assert.ok(Array.isArray(result.reasons));
    if (result.compatible) {
      compatibleCount += 1;
      for (const node of article.body) {
        assert.ok(['p', 'heading', 'list', 'figure', 'blockquote'].includes(node.type));
      }
    } else {
      incompatibleCount += 1;
      assert.ok(result.reasons.length > 0, `Incompatible article "${article.slug}" must report reasons`);
    }
  }

  assert.equal(compatibleCount + incompatibleCount, 190);
  assert.ok(incompatibleCount > 0, 'Expected rich articles to trigger Compatibility Guard (JSON Mode)');
});

test('News DTO ValidationPipe boundaries: blank optionals, null clearing, invalid inputs, forbidNonWhitelisted', async () => {
  const blankValid = await expectValid(
    CreateNewsPostInput,
    {
      title: 'Valid Boundary News Title',
      slug: '   ',
      metaTitle: '',
      metaDescription: ' ',
      badge: '',
      category: '  ',
      author: '',
      coverImage: '   ',
      excerpt: '',
      dateFormatted: '',
      publishedAt: '',
      body: [{ type: 'p', children: ['Content'] }],
    },
    'CreateNewsPostInput blank optional strings'
  );
  assert.equal(blankValid.slug, undefined);
  assert.equal(blankValid.coverImage, undefined);
  assert.equal(blankValid.publishedAt, undefined);

  const nullUpdate = await expectValid(
    UpdateNewsPostInput,
    {
      coverImage: null,
      metaTitle: null,
      metaDescription: null,
      author: null,
      excerpt: null,
      dateFormatted: null,
      publishedAt: null,
    },
    'UpdateNewsPostInput explicit nulls'
  );
  assert.equal(nullUpdate.coverImage, null);
  assert.equal(nullUpdate.metaTitle, null);
  assert.equal(nullUpdate.publishedAt, null);

  await expectInvalid(
    CreateNewsPostInput,
    { title: 'a', body: [{ type: 'p', children: ['x'] }] },
    'CreateNewsPostInput title="a"'
  );
  await expectInvalid(
    CreateNewsPostInput,
    { title: 'Valid Title', body: [] },
    'CreateNewsPostInput empty body=[]'
  );
  await expectInvalid(
    UpdateNewsPostInput,
    { body: [] },
    'UpdateNewsPostInput empty body=[]'
  );
  await expectInvalid(
    CreateNewsPostInput,
    { title: 'Valid Title', body: [{ foo: 1 }] },
    'CreateNewsPostInput body=[{foo:1}]'
  );
  await expectInvalid(
    CreateNewsPostInput,
    { title: 'Valid Title', body: [{ type: '   ' }] },
    'CreateNewsPostInput body=[{type:"   "}]'
  );
  await expectInvalid(
    CreateNewsPostInput,
    { title: 'Valid Title', publishedAt: 'not-a-date', body: [{ type: 'p', children: ['x'] }] },
    'CreateNewsPostInput invalid publishedAt'
  );
  await expectInvalid(
    CreateNewsPostInput,
    { title: 'Valid Title', body: [{ type: 'p', children: ['x'] }], hack: true },
    'CreateNewsPostInput forbidNonWhitelisted'
  );
  await expectInvalid(
    UpdateNewsPostInput,
    { title: 'Valid Title', hack: true },
    'UpdateNewsPostInput forbidNonWhitelisted'
  );
});

test('JobPosting DTO ValidationPipe boundaries: blank optionals, null closingDate (no 1970-01-01), invalid inputs', async () => {
  const blankJob = await expectValid(
    CreateJobPostingInput,
    {
      title: 'Production Lead',
      slug: '',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      workplaceType: '  ',
      salaryRange: '',
      summary: 'Lead project delivery',
      description: 'Detailed role description here.',
      applyUrl: '   ',
      applyEmail: '',
      publishedAt: '',
      closingDate: '',
    },
    'CreateJobPostingInput blank optionals'
  );
  assert.equal(blankJob.applyUrl, undefined);
  assert.equal(blankJob.applyEmail, undefined);
  assert.equal(blankJob.closingDate, undefined);

  await expectValid(
    CreateJobPostingInput,
    {
      title: 'Production Lead',
      department: 'Delivery',
      location: 'London',
      employmentType: 'CONTRACT',
      summary: 'Lead project delivery',
      description: 'Detailed role description here.',
      applyUrl: 'https://rapiergroup.com/apply',
      applyEmail: 'careers@rapiergroup.com',
    },
    'CreateJobPostingInput valid URL and email'
  );

  await expectValid(
    CreateJobPostingInput,
    {
      title: 'Local Dev Apply URL',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      summary: 'Lead project delivery',
      description: 'Detailed role description here.',
      applyUrl: 'http://localhost:3000/apply',
    },
    'CreateJobPostingInput localhost URL'
  );

  const nullUpdate = await expectValid(
    UpdateJobPostingInput,
    {
      closingDate: null,
      applyUrl: null,
      applyEmail: null,
      salaryRange: null,
    },
    'UpdateJobPostingInput explicit nulls'
  );
  assert.equal(nullUpdate.closingDate, null, 'closingDate: null must remain null (not 1970-01-01)');
  assert.equal(nullUpdate.applyUrl, null);
  assert.equal(nullUpdate.applyEmail, null);
  assert.equal(nullUpdate.salaryRange, null);

  await expectInvalid(
    CreateJobPostingInput,
    {
      title: 'a',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      summary: 'Summary',
      description: 'Description',
    },
    'CreateJobPostingInput title="a"'
  );
  await expectInvalid(
    CreateJobPostingInput,
    {
      title: 'Valid Role',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      summary: 'Summary',
      description: 'Description',
      applyEmail: 'not-an-email',
    },
    'CreateJobPostingInput bad email'
  );
  await expectInvalid(
    CreateJobPostingInput,
    {
      title: 'Valid Role',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      summary: 'Summary',
      description: 'Description',
      applyUrl: 'not-a-url',
    },
    'CreateJobPostingInput bad URL ("not-a-url")'
  );
  await expectInvalid(
    CreateJobPostingInput,
    {
      title: 'Valid Role',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      summary: 'Summary',
      description: 'Description',
      applyUrl: 'javascript:alert(1)',
    },
    'CreateJobPostingInput javascript: URL'
  );
  await expectInvalid(
    CreateJobPostingInput,
    {
      title: 'Valid Role',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      summary: 'Summary',
      description: 'Description',
      closingDate: 'not-a-date',
    },
    'CreateJobPostingInput invalid closingDate'
  );
  await expectInvalid(
    CreateJobPostingInput,
    {
      title: 'Valid Role',
      department: 'Delivery',
      location: 'London',
      employmentType: 'FULL_TIME',
      summary: 'Summary',
      description: 'Description',
      hack: true,
    },
    'CreateJobPostingInput forbidNonWhitelisted'
  );
});

test('LoginInput ValidationPipe boundaries', async () => {
  await expectValid(
    LoginInput,
    { email: 'admin@rapiergroup.com', password: 'MaxxAdmin2026!' },
    'LoginInput valid'
  );
  await expectInvalid(
    LoginInput,
    { email: 'not-an-email', password: 'secret' },
    'LoginInput invalid email'
  );
  await expectInvalid(
    LoginInput,
    { email: 'admin@rapiergroup.com', password: '' },
    'LoginInput empty password'
  );
  await expectInvalid(
    LoginInput,
    { email: 'admin@rapiergroup.com', password: 'secret', hack: true },
    'LoginInput forbidNonWhitelisted'
  );
});

test('Frontend admin-api normalization & api safeDecodeSlug / backendUnavailable handling', async () => {
  let capturedVariables = null;
  const originalFetch = globalThis.fetch;

  const mockFetch = (payload, status = 200) => {
    globalThis.fetch = async (_url, init) => {
      capturedVariables = JSON.parse(init.body).variables;
      return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
      };
    };
  };

  try {
    mockFetch({
      data: {
        createNewsPost: {
          id: '1',
          slug: 'my-title',
          title: 'My Title',
          badge: 'NEWS',
          category: 'NEWS',
          tags: [],
          body: [{ type: 'p', children: ['Hi'] }],
          publishedAt: '2026-01-01T00:00:00Z',
          dateFormatted: '1 January 2026',
          status: 'DRAFT',
          featured: false,
          relatedSlugs: [],
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      },
    });
    await adminApi.createNewsPost({
      title: '  My Title  ',
      slug: '   ',
      coverImage: '',
      metaTitle: ' ',
      excerpt: '',
      publishedAt: '',
      body: [{ type: 'p', children: ['Hi'] }],
    });
    assert.deepEqual(capturedVariables.input, {
      title: 'My Title',
      body: [{ type: 'p', children: ['Hi'] }],
    });

    mockFetch({
      data: {
        updateNewsPost: {
          id: '1',
          slug: 'my-title',
          title: 'My Title',
          badge: 'NEWS',
          category: 'NEWS',
          tags: [],
          body: [{ type: 'p', children: ['Hi'] }],
          publishedAt: '2026-01-01T00:00:00Z',
          dateFormatted: '1 January 2026',
          status: 'DRAFT',
          featured: false,
          relatedSlugs: [],
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      },
    });
    await adminApi.updateNewsPost('1', {
      slug: '   ',
      coverImage: null,
      metaTitle: null,
      excerpt: '   ',
    });
    assert.deepEqual(capturedVariables.input, {
      coverImage: null,
      metaTitle: null,
    });

    mockFetch({
      data: {
        updateJobPosting: {
          id: '1',
          slug: 'role',
          title: 'Role',
          department: 'Eng',
          location: 'London',
          employmentType: 'FULL_TIME',
          workplaceType: 'Hybrid',
          summary: 'Summary',
          description: 'Description',
          requirements: [],
          benefits: [],
          isActive: true,
          featured: false,
          publishedAt: '2026-01-01T00:00:00Z',
          closingDate: null,
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      },
    });
    await adminApi.updateJobPosting('1', {
      closingDate: null,
      applyUrl: null,
      applyEmail: null,
      salaryRange: null,
    });
    assert.deepEqual(capturedVariables.input, {
      closingDate: null,
      applyUrl: null,
      applyEmail: null,
      salaryRange: null,
    });

    assert.equal(
      publicApi.safeDecodeSlug('today-were-celebrating-global-exhibitions-day-2024-%F0%9F%8C%8E'),
      'today-were-celebrating-global-exhibitions-day-2024-🌎'
    );
    assert.equal(publicApi.safeDecodeSlug('foo-%ZZ-bar'), 'foo-%ZZ-bar');
    assert.equal(publicApi.safeDecodeSlug('foo-100%-bar'), 'foo-100%-bar');
    assert.equal(publicApi.safeDecodeSlug('%E0%A4%A'), '%E0%A4%A');

    mockFetch({ data: { newsPost: null } });
    const cleanNull = await publicApi.fetchNewsPostBySlug('foo-%ZZ-bar');
    assert.equal(cleanNull.backendUnavailable, false);
    assert.equal(cleanNull.data, null);
    assert.equal(capturedVariables.slug, 'foo-%ZZ-bar');

    globalThis.fetch = async () => {
      throw new Error('ECONNREFUSED');
    };
    const netFail = await publicApi.fetchJobPostingBySlug('foo-%ZZ-bar');
    assert.equal(netFail.backendUnavailable, true);
    assert.equal(netFail.data, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Backend resolveCorsConfig: defaults, trailing slash, Vercel previews, wildcard, disallowed, headers', async () => {
  const evalOrigin = (corsConfig, requestOrigin) =>
    new Promise((resolve) => {
      assert.equal(typeof corsConfig.origin, 'function');
      corsConfig.origin(requestOrigin, (err, allow) => resolve({ err, allow }));
    });

  const defaultConfig = resolveCorsConfig(undefined);
  assert.equal(defaultConfig.credentials, true);
  assert.ok(Array.isArray(defaultConfig.methods) && defaultConfig.methods.includes('OPTIONS'));
  assert.ok(
    Array.isArray(defaultConfig.allowedHeaders) &&
      defaultConfig.allowedHeaders.includes('Authorization') &&
      defaultConfig.allowedHeaders.includes('Content-Type')
  );

  for (const allowed of [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://maxx-business.vercel.app',
    'https://maxx-business.vercel.app/',
    'https://maxx-business-git-main-demo.vercel.app',
  ]) {
    const res = await evalOrigin(defaultConfig, allowed);
    assert.equal(res.err, null, `Origin ${allowed} must not error`);
    assert.equal(res.allow, true, `Origin ${allowed} should be allowed by default`);
  }

  const noOriginRes = await evalOrigin(defaultConfig, undefined);
  assert.equal(noOriginRes.err, null);
  assert.equal(noOriginRes.allow, true);

  const disallowedRes = await evalOrigin(defaultConfig, 'https://evil.example.com');
  assert.equal(disallowedRes.err, null, 'Disallowed origin must call callback(null, false) cleanly without error');
  assert.equal(disallowedRes.allow, false);

  const trailingSlashConfigured = resolveCorsConfig('https://maxx-business.vercel.app/');
  assert.deepEqual(await evalOrigin(trailingSlashConfigured, 'https://maxx-business.vercel.app'), {
    err: null,
    allow: true,
  });
  assert.deepEqual(
    await evalOrigin(trailingSlashConfigured, 'https://maxx-business-git-main-demo.vercel.app'),
    { err: null, allow: true }
  );
  assert.deepEqual(await evalOrigin(trailingSlashConfigured, 'https://evil.example.com'), {
    err: null,
    allow: false,
  });

  const customOnly = resolveCorsConfig('https://custom.example.com/');
  assert.deepEqual(await evalOrigin(customOnly, 'https://custom.example.com'), {
    err: null,
    allow: true,
  });
  assert.deepEqual(
    await evalOrigin(customOnly, 'https://maxx-business-git-main-demo.vercel.app'),
    { err: null, allow: false }
  );

  const wildcardConfig = resolveCorsConfig('*');
  assert.equal(wildcardConfig.origin, true);
  assert.equal(wildcardConfig.credentials, true);
});

test('Frontend GraphQL endpoint normalization (graphql.ts & admin-api.ts)', async () => {
  const originalFetch = globalThis.fetch;
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const originalWindow = globalThis.window;
  const origGraphqlApiUrl = process.env.GRAPHQL_API_URL;
  const origPublicGraphqlUrl = process.env.NEXT_PUBLIC_GRAPHQL_URL;

  let capturedUrl = null;
  globalThis.fetch = async (url) => {
    capturedUrl = url;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          me: { id: '1', email: 'admin@rapiergroup.com', name: 'Admin', role: 'ADMIN' },
        },
      }),
    };
  };

  const captureAdminUrl = async () => {
    capturedUrl = null;
    await adminApi.fetchMe('test-token');
    return capturedUrl;
  };

  const setServerEnv = () => {
    delete globalThis.window;
  };
  const setBrowserEnv = () => {
    globalThis.window = {};
  };

  try {
    // 1. Server-side fallback when env vars are unset
    setServerEnv();
    delete process.env.GRAPHQL_API_URL;
    delete process.env.NEXT_PUBLIC_GRAPHQL_URL;
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'http://localhost:4000/graphql');
    assert.equal(await captureAdminUrl(), 'http://localhost:4000/graphql');

    // 2. Server-side respects GRAPHQL_API_URL and normalizes missing /graphql or trailing slash
    process.env.GRAPHQL_API_URL = 'https://internal-api.example.com';
    process.env.NEXT_PUBLIC_GRAPHQL_URL = 'https://maxx-server-0guj.onrender.com';
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'https://internal-api.example.com/graphql');
    assert.equal(await captureAdminUrl(), 'https://internal-api.example.com/graphql');

    process.env.GRAPHQL_API_URL = 'https://maxx-server-0guj.onrender.com/graphql/';
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'https://maxx-server-0guj.onrender.com/graphql');
    assert.equal(await captureAdminUrl(), 'https://maxx-server-0guj.onrender.com/graphql');

    // 3. Server-side falls back to NEXT_PUBLIC_GRAPHQL_URL when GRAPHQL_API_URL is unset
    delete process.env.GRAPHQL_API_URL;
    process.env.NEXT_PUBLIC_GRAPHQL_URL = 'https://maxx-server-0guj.onrender.com';
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'https://maxx-server-0guj.onrender.com/graphql');
    assert.equal(await captureAdminUrl(), 'https://maxx-server-0guj.onrender.com/graphql');

    process.env.NEXT_PUBLIC_GRAPHQL_URL = 'https://maxx-server-0guj.onrender.com/graphql/';
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'https://maxx-server-0guj.onrender.com/graphql');
    assert.equal(await captureAdminUrl(), 'https://maxx-server-0guj.onrender.com/graphql');

    // 4. Client-side (typeof window !== 'undefined') uses NEXT_PUBLIC_GRAPHQL_URL and ignores GRAPHQL_API_URL
    setBrowserEnv();
    process.env.GRAPHQL_API_URL = 'http://localhost:4000/graphql';
    process.env.NEXT_PUBLIC_GRAPHQL_URL = 'https://maxx-server-0guj.onrender.com';
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'https://maxx-server-0guj.onrender.com/graphql');
    assert.equal(await captureAdminUrl(), 'https://maxx-server-0guj.onrender.com/graphql');

    process.env.NEXT_PUBLIC_GRAPHQL_URL = '  https://maxx-server-0guj.onrender.com/graphql/  ';
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'https://maxx-server-0guj.onrender.com/graphql');
    assert.equal(await captureAdminUrl(), 'https://maxx-server-0guj.onrender.com/graphql');

    delete process.env.NEXT_PUBLIC_GRAPHQL_URL;
    assert.equal(graphqlClient.getGraphQLEndpoint(), 'http://localhost:4000/graphql');
    assert.equal(await captureAdminUrl(), 'http://localhost:4000/graphql');
  } finally {
    globalThis.fetch = originalFetch;
    if (hadWindow) {
      globalThis.window = originalWindow;
    } else {
      delete globalThis.window;
    }
    if (origGraphqlApiUrl === undefined) {
      delete process.env.GRAPHQL_API_URL;
    } else {
      process.env.GRAPHQL_API_URL = origGraphqlApiUrl;
    }
    if (origPublicGraphqlUrl === undefined) {
      delete process.env.NEXT_PUBLIC_GRAPHQL_URL;
    } else {
      process.env.NEXT_PUBLIC_GRAPHQL_URL = origPublicGraphqlUrl;
    }
  }
});

let passed = 0;
let failed = 0;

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
