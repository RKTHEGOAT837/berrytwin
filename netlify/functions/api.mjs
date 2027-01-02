var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/@netlify/blobs/dist/main.js
var main_exports = {};
__export(main_exports, {
  connectLambda: () => connectLambda,
  getDeployStore: () => getDeployStore,
  getStore: () => getStore,
  listStores: () => listStores,
  setEnvironmentContext: () => setEnvironmentContext
});

// node_modules/@netlify/runtime-utils/dist/main.js
var getString = (input) => typeof input === "string" ? input : JSON.stringify(input);
var base64Decode = globalThis.Buffer ? (input) => Buffer.from(input, "base64").toString() : (input) => atob(input);
var base64Encode = globalThis.Buffer ? (input) => Buffer.from(getString(input)).toString("base64") : (input) => btoa(getString(input));
var getEnvironment = () => {
  const { Deno, Netlify: Netlify2, process: process2 } = globalThis;
  return Netlify2?.env ?? Deno?.env ?? {
    delete: (key) => delete process2?.env[key],
    get: (key) => process2?.env[key],
    has: (key) => Boolean(process2?.env[key]),
    set: (key, value) => {
      if (process2?.env) {
        process2.env[key] = value;
      }
    },
    toObject: () => process2?.env ?? {}
  };
};

// node_modules/@netlify/otel/dist/main.js
var GET_TRACER = "__netlify__getTracer";
var getTracer = (name, version) => {
  return globalThis[GET_TRACER]?.(name, version);
};
function withActiveSpan(tracer, name, optionsOrFn, contextOrFn, fn) {
  const func = typeof contextOrFn === "function" ? contextOrFn : typeof optionsOrFn === "function" ? optionsOrFn : fn;
  if (!func) {
    throw new Error("function to execute with active span is missing");
  }
  if (!tracer) {
    return func();
  }
  return tracer.withActiveSpan(name, optionsOrFn, contextOrFn, func);
}

// node_modules/@netlify/blobs/dist/chunk-FWVYH726.js
var getEnvironmentContext = () => {
  const context = globalThis.netlifyBlobsContext || getEnvironment().get("NETLIFY_BLOBS_CONTEXT");
  if (typeof context !== "string" || !context) {
    return {};
  }
  const data = base64Decode(context);
  try {
    return JSON.parse(data);
  } catch {
  }
  return {};
};
var setEnvironmentContext = (context) => {
  const encodedContext = base64Encode(JSON.stringify(context));
  getEnvironment().set("NETLIFY_BLOBS_CONTEXT", encodedContext);
};
var MissingBlobsEnvironmentError = class extends Error {
  constructor(requiredProperties) {
    super(
      `The environment has not been configured to use Netlify Blobs. To use it manually, supply the following properties when creating a store: ${requiredProperties.join(
        ", "
      )}`
    );
    this.name = "MissingBlobsEnvironmentError";
  }
};
var BASE64_PREFIX = "b64;";
var METADATA_HEADER_INTERNAL = "x-amz-meta-user";
var METADATA_HEADER_EXTERNAL = "netlify-blobs-metadata";
var METADATA_MAX_SIZE = 2 * 1024;
var encodeMetadata = (metadata) => {
  if (!metadata) {
    return null;
  }
  const encodedObject = base64Encode(JSON.stringify(metadata));
  const payload = `b64;${encodedObject}`;
  if (METADATA_HEADER_EXTERNAL.length + payload.length > METADATA_MAX_SIZE) {
    throw new Error("Metadata object exceeds the maximum size");
  }
  return payload;
};
var decodeMetadata = (header) => {
  if (!header?.startsWith(BASE64_PREFIX)) {
    return {};
  }
  const encodedData = header.slice(BASE64_PREFIX.length);
  const decodedData = base64Decode(encodedData);
  const metadata = JSON.parse(decodedData);
  return metadata;
};
var getMetadataFromResponse = (response) => {
  if (!response.headers) {
    return {};
  }
  const value = response.headers.get(METADATA_HEADER_EXTERNAL) || response.headers.get(METADATA_HEADER_INTERNAL);
  try {
    return decodeMetadata(value);
  } catch {
    throw new Error(
      "An internal error occurred while trying to retrieve the metadata for an entry. Please try updating to the latest version of the Netlify Blobs client."
    );
  }
};
var NF_ERROR = "x-nf-error";
var NF_REQUEST_ID = "x-nf-request-id";
var DEPLOY_STORE_PREFIX = "deploy:";
var SITE_STORE_PREFIX = "site:";
var isDeniedWrite = (res, { method, storeName }) => (res.status === 401 || res.status === 403) && (method === "put" || method === "delete") && storeName !== void 0 && !storeName.startsWith(DEPLOY_STORE_PREFIX);
var blobsErrorMessage = (res, context) => {
  let details = res.headers.get(NF_ERROR) || `${res.status} status code`;
  if (res.headers.has(NF_REQUEST_ID)) {
    details += `, ID: ${res.headers.get(NF_REQUEST_ID)}`;
  }
  if (isDeniedWrite(res, context)) {
    const storeName = context.storeName?.startsWith(SITE_STORE_PREFIX) ? context.storeName.slice(SITE_STORE_PREFIX.length) : context.storeName;
    return `Netlify Blobs could not write to store '${storeName}' (${details}). Builds and build plugins can only write to deploy-specific stores: use 'getDeployStore' instead of 'getStore', or pass a 'token' with write access to the store. If this code is not running in a build, check that the token and site ID are valid. See https://docs.netlify.com/build/data-and-storage/netlify-blobs/#deploy-specific-stores`;
  }
  return `Netlify Blobs has generated an internal error (${details})`;
};
var BlobsInternalError = class extends Error {
  constructor(res, context = {}) {
    super(blobsErrorMessage(res, context));
    this.name = "BlobsInternalError";
  }
};
var collectIterator = async (iterator) => {
  const result = [];
  for await (const item of iterator) {
    result.push(item);
  }
  return result;
};
function withSpan(span, name, fn) {
  if (span) return fn(span);
  return withActiveSpan(getTracer(), name, (span2) => {
    return fn(span2);
  });
}
var BlobsConsistencyError = class extends Error {
  constructor() {
    super(
      `Netlify Blobs has failed to perform a read using strong consistency because the environment has not been configured with a 'uncachedEdgeURL' property`
    );
    this.name = "BlobsConsistencyError";
  }
};
var REGION_AUTO = "auto";
var regions = {
  "us-east-1": true,
  "us-east-2": true,
  "eu-central-1": true,
  "ap-southeast-1": true,
  "ap-southeast-2": true
};
var isValidRegion = (input) => Object.keys(regions).includes(input);
var InvalidBlobsRegionError = class extends Error {
  constructor(region) {
    super(
      `${region} is not a supported Netlify Blobs region. Supported values are: ${Object.keys(regions).join(", ")}.`
    );
    this.name = "InvalidBlobsRegionError";
  }
};
var DEFAULT_RETRY_DELAY = getEnvironment().get("NODE_ENV") === "test" ? 1 : 5e3;
var MIN_RETRY_DELAY = 1e3;
var MAX_RETRY = 5;
var RATE_LIMIT_HEADER = "X-RateLimit-Reset";
var fetchAndRetry = async (fetch2, url, options, attemptsLeft = MAX_RETRY) => {
  try {
    const res = await fetch2(url, options);
    if (attemptsLeft > 0 && (res.status === 429 || res.status >= 500)) {
      const delay = getDelay(res.headers.get(RATE_LIMIT_HEADER));
      await sleep(delay);
      return fetchAndRetry(fetch2, url, options, attemptsLeft - 1);
    }
    return res;
  } catch (error) {
    if (attemptsLeft === 0) {
      throw error;
    }
    const delay = getDelay();
    await sleep(delay);
    return fetchAndRetry(fetch2, url, options, attemptsLeft - 1);
  }
};
var getDelay = (rateLimitReset) => {
  if (!rateLimitReset) {
    return DEFAULT_RETRY_DELAY;
  }
  return Math.max(Number(rateLimitReset) * 1e3 - Date.now(), MIN_RETRY_DELAY);
};
var sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});
var SIGNED_URL_ACCEPT_HEADER = "application/json;type=signed-url";
var Client = class {
  constructor({ apiURL, consistency, edgeURL, fetch: fetch2, region, siteID, token, uncachedEdgeURL }) {
    this.apiURL = apiURL;
    this.consistency = consistency ?? "eventual";
    this.edgeURL = edgeURL;
    this.fetch = fetch2 ?? globalThis.fetch;
    this.region = region;
    this.siteID = siteID;
    this.token = token;
    this.uncachedEdgeURL = uncachedEdgeURL;
    if (!this.fetch) {
      throw new Error(
        "Netlify Blobs could not find a `fetch` client in the global scope. You can either update your runtime to a version that includes `fetch` (like Node.js 18.0.0 or above), or you can supply your own implementation using the `fetch` property."
      );
    }
  }
  async getFinalRequest({
    consistency: opConsistency,
    key,
    metadata,
    method,
    parameters = {},
    storeName
  }) {
    const encodedMetadata = encodeMetadata(metadata);
    const consistency = opConsistency ?? this.consistency;
    let urlPath = `/${this.siteID}`;
    if (storeName) {
      urlPath += `/${storeName}`;
    }
    if (key) {
      urlPath += `/${key}`;
    }
    if (this.edgeURL) {
      if (consistency === "strong" && !this.uncachedEdgeURL) {
        throw new BlobsConsistencyError();
      }
      const headers = {
        authorization: `Bearer ${this.token}`
      };
      if (encodedMetadata) {
        headers[METADATA_HEADER_INTERNAL] = encodedMetadata;
      }
      if (this.region) {
        urlPath = `/region:${this.region}${urlPath}`;
      }
      const url2 = new URL(urlPath, consistency === "strong" ? this.uncachedEdgeURL : this.edgeURL);
      for (const key2 in parameters) {
        url2.searchParams.set(key2, parameters[key2]);
      }
      return {
        headers,
        url: url2.toString()
      };
    }
    const apiHeaders = { authorization: `Bearer ${this.token}` };
    const url = new URL(`/api/v1/blobs${urlPath}`, this.apiURL ?? "https://api.netlify.com");
    for (const key2 in parameters) {
      url.searchParams.set(key2, parameters[key2]);
    }
    if (this.region) {
      url.searchParams.set("region", this.region);
    }
    if (storeName === void 0 || key === void 0) {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    if (encodedMetadata) {
      apiHeaders[METADATA_HEADER_EXTERNAL] = encodedMetadata;
    }
    if (method === "head" || method === "delete") {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    const res = await this.fetch(url.toString(), {
      headers: { ...apiHeaders, accept: SIGNED_URL_ACCEPT_HEADER },
      method
    });
    if (res.status !== 200) {
      throw new BlobsInternalError(res, { method, storeName });
    }
    const { url: signedURL } = await res.json();
    const userHeaders = encodedMetadata ? { [METADATA_HEADER_INTERNAL]: encodedMetadata } : void 0;
    return {
      headers: userHeaders,
      url: signedURL
    };
  }
  async makeRequest({
    body,
    conditions = {},
    consistency,
    headers: extraHeaders,
    key,
    metadata,
    method,
    parameters,
    storeName
  }) {
    const { headers: baseHeaders = {}, url } = await this.getFinalRequest({
      consistency,
      key,
      metadata,
      method,
      parameters,
      storeName
    });
    const headers = {
      ...baseHeaders,
      ...extraHeaders
    };
    if (method === "put") {
      headers["cache-control"] = "max-age=0, stale-while-revalidate=60";
    }
    if ("onlyIfMatch" in conditions && conditions.onlyIfMatch) {
      headers["if-match"] = conditions.onlyIfMatch;
    } else if ("onlyIfNew" in conditions && conditions.onlyIfNew) {
      headers["if-none-match"] = "*";
    }
    const options = {
      body,
      headers,
      method
    };
    if (body instanceof ReadableStream) {
      options.duplex = "half";
    }
    return fetchAndRetry(this.fetch, url, options);
  }
};
var getClientOptions = (options, contextOverride) => {
  const context = contextOverride ?? getEnvironmentContext();
  const siteID = context.siteID ?? options.siteID;
  const token = context.token ?? options.token;
  if (!siteID || !token) {
    throw new MissingBlobsEnvironmentError(["siteID", "token"]);
  }
  if (options.region !== void 0 && !isValidRegion(options.region)) {
    throw new InvalidBlobsRegionError(options.region);
  }
  const clientOptions = {
    apiURL: context.apiURL ?? options.apiURL,
    consistency: options.consistency,
    edgeURL: context.edgeURL ?? options.edgeURL,
    fetch: options.fetch,
    region: options.region,
    siteID,
    token,
    uncachedEdgeURL: context.uncachedEdgeURL ?? options.uncachedEdgeURL
  };
  return clientOptions;
};

// node_modules/@netlify/blobs/dist/main.js
var connectLambda = (event) => {
  const rawData = base64Decode(event.blobs);
  const data = JSON.parse(rawData);
  const environmentContext = {
    deployID: event.headers["x-nf-deploy-id"],
    edgeURL: data.url,
    siteID: event.headers["x-nf-site-id"],
    token: data.token
  };
  setEnvironmentContext(environmentContext);
};
var LEGACY_STORE_INTERNAL_PREFIX = "netlify-internal/legacy-namespace/";
var STATUS_OK = 200;
var STATUS_PRE_CONDITION_FAILED = 412;
var Store = class _Store {
  constructor(options) {
    this.client = options.client;
    if ("deployID" in options) {
      _Store.validateDeployID(options.deployID);
      let name = DEPLOY_STORE_PREFIX + options.deployID;
      if (options.name) {
        name += `:${options.name}`;
      }
      this.name = name;
    } else if (options.name.startsWith(LEGACY_STORE_INTERNAL_PREFIX)) {
      const storeName = options.name.slice(LEGACY_STORE_INTERNAL_PREFIX.length);
      _Store.validateStoreName(storeName);
      this.name = storeName;
    } else {
      _Store.validateStoreName(options.name);
      this.name = SITE_STORE_PREFIX + options.name;
    }
  }
  async delete(key) {
    const res = await this.client.makeRequest({ key, method: "delete", storeName: this.name });
    if (![200, 204, 404].includes(res.status)) {
      throw new BlobsInternalError(res, { method: "delete", storeName: this.name });
    }
  }
  async deleteAll() {
    let totalDeletedBlobs = 0;
    let hasMore = true;
    while (hasMore) {
      const res = await this.client.makeRequest({ method: "delete", storeName: this.name });
      if (res.status !== 200) {
        throw new BlobsInternalError(res, { method: "delete", storeName: this.name });
      }
      const data = await res.json();
      if (typeof data.blobs_deleted !== "number") {
        throw new BlobsInternalError(res);
      }
      totalDeletedBlobs += data.blobs_deleted;
      hasMore = typeof data.has_more === "boolean" && data.has_more;
    }
    return {
      deletedBlobs: totalDeletedBlobs
    };
  }
  async get(key, options) {
    return withSpan(options?.span, "blobs.get", async (span) => {
      const { consistency, type } = options ?? {};
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.type": type,
        "blobs.method": "GET",
        "blobs.consistency": consistency
      });
      const res = await this.client.makeRequest({
        consistency,
        key,
        method: "get",
        storeName: this.name
      });
      span?.setAttributes({
        "blobs.response.body.size": res.headers.get("content-length") ?? void 0,
        "blobs.response.status": res.status
      });
      if (res.status === 404) {
        return null;
      }
      if (res.status !== 200) {
        throw new BlobsInternalError(res);
      }
      if (type === void 0 || type === "text") {
        return res.text();
      }
      if (type === "arrayBuffer") {
        return res.arrayBuffer();
      }
      if (type === "blob") {
        return res.blob();
      }
      if (type === "json") {
        return res.json();
      }
      if (type === "stream") {
        return res.body;
      }
      throw new BlobsInternalError(res);
    });
  }
  async getMetadata(key, options = {}) {
    return withSpan(options?.span, "blobs.getMetadata", async (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "HEAD",
        "blobs.consistency": options.consistency
      });
      const res = await this.client.makeRequest({
        consistency: options.consistency,
        key,
        method: "head",
        storeName: this.name
      });
      span?.setAttributes({
        "blobs.response.status": res.status
      });
      if (res.status === 404) {
        return null;
      }
      if (res.status !== 200 && res.status !== 304) {
        throw new BlobsInternalError(res);
      }
      const etag = res?.headers.get("etag") ?? void 0;
      const metadata = getMetadataFromResponse(res);
      const result = {
        etag,
        metadata
      };
      return result;
    });
  }
  async getWithMetadata(key, options) {
    return withSpan(options?.span, "blobs.getWithMetadata", async (span) => {
      const { consistency, etag: requestETag, type } = options ?? {};
      const headers = requestETag ? { "if-none-match": requestETag } : void 0;
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "GET",
        "blobs.consistency": options?.consistency,
        "blobs.type": type,
        "blobs.request.etag": requestETag
      });
      const res = await this.client.makeRequest({
        consistency,
        headers,
        key,
        method: "get",
        storeName: this.name
      });
      const responseETag = res?.headers.get("etag") ?? void 0;
      span?.setAttributes({
        "blobs.response.body.size": res.headers.get("content-length") ?? void 0,
        "blobs.response.etag": responseETag,
        "blobs.response.status": res.status
      });
      if (res.status === 404) {
        return null;
      }
      if (res.status !== 200 && res.status !== 304) {
        throw new BlobsInternalError(res);
      }
      const metadata = getMetadataFromResponse(res);
      const result = {
        etag: responseETag,
        metadata
      };
      if (res.status === 304 && requestETag) {
        return { data: null, ...result };
      }
      if (type === void 0 || type === "text") {
        return { data: await res.text(), ...result };
      }
      if (type === "arrayBuffer") {
        return { data: await res.arrayBuffer(), ...result };
      }
      if (type === "blob") {
        return { data: await res.blob(), ...result };
      }
      if (type === "json") {
        return { data: await res.json(), ...result };
      }
      if (type === "stream") {
        return { data: res.body, ...result };
      }
      throw new Error(`Invalid 'type' property: ${type}. Expected: arrayBuffer, blob, json, stream, or text.`);
    });
  }
  list(options = {}) {
    return withSpan(options.span, "blobs.list", (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.method": "GET",
        "blobs.list.paginate": options.paginate ?? false
      });
      const iterator = this.getListIterator(options);
      if (options.paginate) {
        return iterator;
      }
      return collectIterator(iterator).then(
        (items) => items.reduce(
          (acc, item) => ({
            blobs: [...acc.blobs, ...item.blobs],
            directories: [...acc.directories, ...item.directories]
          }),
          { blobs: [], directories: [] }
        )
      );
    });
  }
  async set(key, data, options = {}) {
    return withSpan(options.span, "blobs.set", async (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "PUT",
        "blobs.data.size": typeof data == "string" ? data.length : data instanceof Blob ? data.size : data.byteLength,
        "blobs.data.type": typeof data == "string" ? "string" : data instanceof Blob ? "blob" : "arrayBuffer",
        "blobs.atomic": Boolean(options.onlyIfMatch ?? options.onlyIfNew)
      });
      _Store.validateKey(key);
      const conditions = _Store.getConditions(options);
      const res = await this.client.makeRequest({
        conditions,
        body: data,
        key,
        metadata: options.metadata,
        method: "put",
        storeName: this.name
      });
      const etag = res.headers.get("etag") ?? "";
      span?.setAttributes({
        "blobs.response.etag": etag,
        "blobs.response.status": res.status
      });
      if (conditions) {
        return res.status === STATUS_PRE_CONDITION_FAILED ? { modified: false } : { etag, modified: true };
      }
      if (res.status === STATUS_OK) {
        return {
          etag,
          modified: true
        };
      }
      throw new BlobsInternalError(res, { method: "put", storeName: this.name });
    });
  }
  async setJSON(key, data, options = {}) {
    return withSpan(options.span, "blobs.setJSON", async (span) => {
      span?.setAttributes({
        "blobs.store": this.name,
        "blobs.key": key,
        "blobs.method": "PUT",
        "blobs.data.type": "json",
        "blobs.atomic": Boolean(options.onlyIfMatch ?? options.onlyIfNew)
      });
      _Store.validateKey(key);
      const conditions = _Store.getConditions(options);
      const payload = JSON.stringify(data);
      const headers = {
        "content-type": "application/json"
      };
      const res = await this.client.makeRequest({
        conditions,
        body: payload,
        headers,
        key,
        metadata: options.metadata,
        method: "put",
        storeName: this.name
      });
      const etag = res.headers.get("etag") ?? "";
      span?.setAttributes({
        "blobs.response.etag": etag,
        "blobs.response.status": res.status
      });
      if (conditions) {
        return res.status === STATUS_PRE_CONDITION_FAILED ? { modified: false } : { etag, modified: true };
      }
      if (res.status === STATUS_OK) {
        return {
          etag,
          modified: true
        };
      }
      throw new BlobsInternalError(res, { method: "put", storeName: this.name });
    });
  }
  static formatListResultBlob(result) {
    if (!result.key) {
      return null;
    }
    return {
      etag: result.etag,
      key: result.key
    };
  }
  static getConditions(options) {
    if ("onlyIfMatch" in options && "onlyIfNew" in options) {
      throw new Error(
        `The 'onlyIfMatch' and 'onlyIfNew' options are mutually exclusive. Using 'onlyIfMatch' will make the write succeed only if there is an entry for the key with the given content, while 'onlyIfNew' will make the write succeed only if there is no entry for the key.`
      );
    }
    if ("onlyIfMatch" in options && options.onlyIfMatch) {
      if (typeof options.onlyIfMatch !== "string") {
        throw new Error(`The 'onlyIfMatch' property expects a string representing an ETag.`);
      }
      return {
        onlyIfMatch: options.onlyIfMatch
      };
    }
    if ("onlyIfNew" in options && options.onlyIfNew) {
      if (typeof options.onlyIfNew !== "boolean") {
        throw new Error(
          `The 'onlyIfNew' property expects a boolean indicating whether the write should fail if an entry for the key already exists.`
        );
      }
      return {
        onlyIfNew: true
      };
    }
  }
  static validateKey(key) {
    if (key === "") {
      throw new Error("Blob key must not be empty.");
    }
    if (key.startsWith("/") || key.startsWith("%2F")) {
      throw new Error("Blob key must not start with forward slash (/).");
    }
    if (new TextEncoder().encode(key).length > 600) {
      throw new Error(
        "Blob key must be a sequence of Unicode characters whose UTF-8 encoding is at most 600 bytes long."
      );
    }
  }
  static validateDeployID(deployID) {
    if (!/^\w{1,24}$/.test(deployID)) {
      throw new Error(`'${deployID}' is not a valid Netlify deploy ID.`);
    }
  }
  static validateStoreName(name) {
    if (name.includes("/") || name.includes("%2F")) {
      throw new Error("Store name must not contain forward slashes (/).");
    }
    if (new TextEncoder().encode(name).length > 64) {
      throw new Error(
        "Store name must be a sequence of Unicode characters whose UTF-8 encoding is at most 64 bytes long."
      );
    }
  }
  getListIterator(options) {
    const { client, name: storeName } = this;
    const parameters = {};
    if (options?.prefix) {
      parameters.prefix = options.prefix;
    }
    if (options?.directories) {
      parameters.directories = "true";
    }
    return {
      [Symbol.asyncIterator]() {
        let currentCursor = null;
        let done = false;
        return {
          async next() {
            return withSpan(options?.span, "blobs.list.next", async (span) => {
              span?.setAttributes({
                "blobs.store": storeName,
                "blobs.method": "GET",
                "blobs.list.paginate": options?.paginate ?? false,
                "blobs.list.done": done,
                "blobs.list.cursor": currentCursor ?? void 0
              });
              if (done) {
                return { done: true, value: void 0 };
              }
              const nextParameters = { ...parameters };
              if (currentCursor !== null) {
                nextParameters.cursor = currentCursor;
              }
              const res = await client.makeRequest({
                method: "get",
                parameters: nextParameters,
                storeName
              });
              span?.setAttributes({
                "blobs.response.status": res.status
              });
              let blobs = [];
              let directories = [];
              if (![200, 204, 404].includes(res.status)) {
                throw new BlobsInternalError(res);
              }
              if (res.status === 404) {
                done = true;
              } else {
                const page = await res.json();
                if (page.next_cursor) {
                  currentCursor = page.next_cursor;
                } else {
                  done = true;
                }
                blobs = (page.blobs ?? []).map(_Store.formatListResultBlob).filter(Boolean);
                directories = page.directories ?? [];
              }
              return {
                done: false,
                value: {
                  blobs,
                  directories
                }
              };
            });
          }
        };
      }
    };
  }
};
var getDeployStore = (input = {}, options) => {
  const context = getEnvironmentContext();
  const mergedOptions = typeof input === "string" ? { ...options, name: input } : input;
  const deployID = mergedOptions.deployID ?? context.deployID;
  if (!deployID) {
    throw new MissingBlobsEnvironmentError(["deployID"]);
  }
  const clientOptions = getClientOptions(mergedOptions, context);
  if (!clientOptions.region) {
    if (clientOptions.edgeURL || clientOptions.uncachedEdgeURL) {
      if (!context.primaryRegion) {
        throw new Error(
          "When accessing a deploy store, the Netlify Blobs client needs to be configured with a region, and one was not found in the environment. To manually set the region, set the `region` property in the `getDeployStore` options. If you are using the Netlify CLI, you may have an outdated version; run `npm install -g netlify-cli@latest` to update and try again."
        );
      }
      clientOptions.region = context.primaryRegion;
    } else {
      clientOptions.region = REGION_AUTO;
    }
  }
  const client = new Client(clientOptions);
  return new Store({ client, deployID, name: mergedOptions.name });
};
var getStore = (input, options) => {
  if (typeof input === "string") {
    const contextOverride = options?.siteID && options?.token ? { siteID: options?.siteID, token: options?.token } : void 0;
    const clientOptions = getClientOptions(options ?? {}, contextOverride);
    const client = new Client(clientOptions);
    return new Store({ client, name: input });
  }
  if (typeof input?.name === "string") {
    const { name } = input;
    const contextOverride = input?.siteID && input?.token ? { siteID: input?.siteID, token: input?.token } : void 0;
    const clientOptions = getClientOptions(input, contextOverride);
    if (!name) {
      throw new MissingBlobsEnvironmentError(["name"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, name });
  }
  if (typeof input?.deployID === "string") {
    const clientOptions = getClientOptions(input);
    const { deployID } = input;
    if (!deployID) {
      throw new MissingBlobsEnvironmentError(["deployID"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, deployID });
  }
  throw new Error(
    "The `getStore` method requires the name of the store as a string or as the `name` property of an options object"
  );
};
function listStores(options = {}) {
  const context = getEnvironmentContext();
  const clientOptions = getClientOptions(options, context);
  const client = new Client(clientOptions);
  const iterator = getListIterator(client, SITE_STORE_PREFIX);
  if (options.paginate) {
    return iterator;
  }
  return collectIterator(iterator).then((results) => ({ stores: results.flatMap((page) => page.stores) }));
}
var formatListStoreResponse = (stores) => stores.filter((store) => !store.startsWith(DEPLOY_STORE_PREFIX)).map((store) => store.startsWith(SITE_STORE_PREFIX) ? store.slice(SITE_STORE_PREFIX.length) : store);
var getListIterator = (client, prefix) => {
  const parameters = {
    prefix
  };
  return {
    [Symbol.asyncIterator]() {
      let currentCursor = null;
      let done = false;
      return {
        async next() {
          if (done) {
            return { done: true, value: void 0 };
          }
          const nextParameters = { ...parameters };
          if (currentCursor !== null) {
            nextParameters.cursor = currentCursor;
          }
          const res = await client.makeRequest({
            method: "get",
            parameters: nextParameters
          });
          if (res.status === 404) {
            return { done: true, value: void 0 };
          }
          const page = await res.json();
          if (page.next_cursor) {
            currentCursor = page.next_cursor;
          } else {
            done = true;
          }
          return {
            done: false,
            value: {
              ...page,
              stores: formatListStoreResponse(page.stores)
            }
          };
        }
      };
    }
  };
};

// netlify/functions-src/core.mjs
var core_exports = {};
__export(core_exports, {
  LOADER_COMPAT: () => LOADER_COMPAT,
  default: () => core_default
});
var VERSION = "2.3.0";
var CODE_TTL = 10 * 60 * 1e3;
var SESSION_TTL = 60 * 24 * 3600 * 1e3;
var ADMIN_TTL = 12 * 3600 * 1e3;
var PAIR_SLOTS_DEFAULT = 2;
var MAX_ROWS = 2e3;
var DEFAULT_CONFIG = {
  log_interval_s: 60,
  // how often the berry writes a row
  upload_interval_s: 480,
  // how often it syncs over the hotspot (8 minutes)
  shock_warn_g: 3,
  // starting guesses, to be calibrated on real routes
  shock_bad_g: 6,
  temp_lo_c: 0,
  temp_hi_c: 10,
  squeeze_warn: 40,
  // % of the lid sensor's calibrated range
  squeeze_bad: 70,
  led: true
};
var env = (k) => (globalThis.Netlify ? Netlify.env.get(k) : process.env[k]) || "";
var db = () => getStore({ name: "berrytwin", consistency: "strong" });
var json = (status, body, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...extra
  }
});
var now = () => Date.now();
var isEmail = (e) => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
var clean = (s, n = 200) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function rand(bytes = 24) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(s) {
  const d = typeof s === "string" ? new TextEncoder().encode(s) : s;
  const h = await crypto.subtle.digest("SHA-256", d);
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}
function cmpVer(a, b) {
  const pa = String(a || "0").split(".").map((n) => parseInt(n) || 0);
  const pb = String(b || "0").split(".").map((n) => parseInt(n) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}
var get = (k) => db().get(k, { type: "json" });
var set = (k, v) => db().setJSON(k, v);
var del = (k) => db().delete(k);
async function list(prefix) {
  const { blobs } = await db().list({ prefix });
  return blobs.map((b) => b.key);
}
async function pepper() {
  let p = await get("sys/pepper");
  if (!p) {
    p = { v: rand(32) };
    await set("sys/pepper", p);
  }
  return p.v;
}
async function audit(who, action, detail = "") {
  const t = now();
  await set(`audit/${t}-${rand(3)}`, { t, who, action, detail: clean(detail, 300) });
}
var dayKey = (t) => new Date(t * 1e3).toISOString().slice(0, 10).replace(/-/g, "");
var MailError = class extends Error {
  constructor(msg, code) {
    super(msg);
    this.code = code;
  }
};
var MAIL_BRAND = { name: "BerryTwin", accent: "#be123c", site: "https://berrytwin.netlify.app", tagline: "Fresh produce transit monitoring" };
var MAIL = { page: "#fff5f6", card: "#ffffff", line: "#f3e3e6", ink: "#1c1416", text: "#453b3d", muted: "#6b5a5e", soft: "#fff7f8" };
function mailButton(href, label, kind = "primary") {
  const p = kind === "primary";
  return `<a href="${esc(href)}" style="display:inline-block;background:${p ? MAIL_BRAND.accent : "#ffffff"};color:${p ? "#ffffff" : MAIL.ink};border:1px solid ${p ? MAIL_BRAND.accent : MAIL.line};padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">${esc(label)}</a>`;
}
var mailQuote = (html) => `<div style="white-space:pre-wrap;background:${MAIL.soft};border:1px solid ${MAIL.line};border-left:3px solid ${MAIL_BRAND.accent};padding:12px 14px;border-radius:6px;margin:12px 0;color:${MAIL.text}">${html}</div>`;
function mailShell(title, bodyHtml) {
  const B = MAIL_BRAND, F = "Inter,Segoe UI,Helvetica,Arial,sans-serif";
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>a{color:${B.accent}}</style></head>
<body style="margin:0;padding:0;background:${MAIL.page};font-family:${F};-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${MAIL.page}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:${MAIL.card};border:1px solid ${MAIL.line};border-radius:10px;border-top:4px solid ${B.accent}">
<tr><td style="padding:22px 28px 18px;border-bottom:1px solid ${MAIL.line}"><a href="${B.site}" style="text-decoration:none"><img src="${B.site}/assets/email-logo.png" width="150" alt="${B.name}" style="display:block;border:0;outline:none;width:150px;height:auto;max-width:150px;font-family:${F};font-size:18px;font-weight:700;color:${B.accent}"></a></td></tr>
<tr><td style="padding:26px 28px 28px;color:${MAIL.text};font-size:15px;line-height:1.6">
<h1 style="font-size:19px;line-height:1.3;font-weight:600;color:${MAIL.ink};margin:0 0 14px">${esc(title)}</h1>${bodyHtml}</td></tr>
</table>
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px"><tr><td style="padding:18px 28px;color:${MAIL.muted};font-size:12px;line-height:1.6">
<b style="color:${MAIL.text}">${B.name}</b> \xB7 ${B.tagline}<br>
KhetLabs \xB7 Anand Niketan Satellite, Ahmedabad, India \xB7 <a href="${B.site}" style="color:${MAIL.muted}">${B.site.replace("https://", "")}</a><br>
You received this because this address was used with ${B.name}.</td></tr></table>
</td></tr></table></body></html>`;
}
async function sendMail({ to, subject, html, text, replyTo }) {
  const key = env("BREVO_API_KEY"), from = env("BREVO_SENDER_EMAIL");
  if (!key || !from) throw new MailError("Email is not configured on the server (BREVO_API_KEY / BREVO_SENDER_EMAIL).", "NO_MAILER");
  const body = {
    sender: { name: "BerryTwin", email: from },
    to: (Array.isArray(to) ? to : [to]).map((e) => ({ email: e })),
    subject,
    htmlContent: html,
    textContent: text || subject
  };
  if (replyTo) body.replyTo = { email: replyTo };
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body)
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    let why = out.message || "HTTP " + r.status;
    if (/ip/i.test(why) && /unrecogni|author/i.test(why))
      why += " \u2014 in Brevo, open Security \u2192 Authorised IPs and turn the restriction off (Netlify's servers have no fixed IP).";
    if (/sender/i.test(why)) why += " \u2014 verify the sender address in Brevo \u2192 Senders.";
    throw new MailError(why, "BREVO_" + r.status);
  }
  await set(`mail/${now()}-${rand(3)}`, { t: now(), to: body.to.map((x) => x.email), subject, id: out.messageId || null });
  return out.messageId || true;
}
var SHOP_DEFAULT = [
  {
    id: "starter",
    name: "Starter kit",
    berries: 2,
    price: 7999,
    mrp: 8999,
    active: true,
    badge: "",
    blurb: "Two berries to try on your own route: one in a normal punnet and one in your new packing.",
    features: ["2 BerryTwin berry loggers", "USB-C charging cable", "Owner app on Android, iPhone, Windows and Mac", "Driver app for your drivers", "Live trip map, bruise reports and alerts"]
  },
  {
    id: "farm",
    name: "Farm kit",
    berries: 5,
    price: 17999,
    mrp: 21999,
    active: true,
    badge: "Most popular",
    blurb: "Enough berries to cover a whole truck: top, middle, bottom and door side.",
    features: ["5 BerryTwin berry loggers", "USB-C charging cables", "All BerryTwin apps included", "Owner\u2013driver messages in 13 languages", "Email reports and shareable trip links"]
  },
  {
    id: "fleet",
    name: "Fleet kit",
    berries: 10,
    price: 32999,
    mrp: 43999,
    active: true,
    badge: "Best value",
    blurb: "For packhouses and companies running several trucks every day.",
    features: ["10 BerryTwin berry loggers", "USB-C charging cables", "All BerryTwin apps included", "Priority support", "Help setting up your first trips"]
  }
];
var ORDER_STATUS = ["new", "confirmed", "paid", "shipped", "delivered", "cancelled"];
async function products() {
  return await get("sys/products") || SHOP_DEFAULT;
}
var inr = (n) => "\u20B9" + Math.round(+n || 0).toLocaleString("en-IN");
function publicOrder(o) {
  return { id: o.id, t: o.t, status: o.status, items: o.items, total: o.total, name: o.name, city: o.city, history: (o.history || []).map((h) => ({ t: h.t, status: h.status, note: h.public_note || "" })) };
}
function orderTable(o) {
  return `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px">${o.items.map((i) => `<tr><td style="border-bottom:1px solid #f3d3d8">${esc(i.name)} \xD7 ${i.qty}<br><span style="color:#8a6b70;font-size:12px">${i.berries * i.qty} berries</span></td><td align="right" style="border-bottom:1px solid #f3d3d8">${inr(i.price * i.qty)}</td></tr>`).join("")}
<tr><td><b>Total</b> <span style="color:#8a6b70;font-size:12px">(incl. GST, delivery extra if any)</span></td><td align="right"><b>${inr(o.total)}</b></td></tr></table>`;
}
async function newKit(label, slots, who) {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const c = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => A[b % A.length]).join("");
  await set("kit/" + await sha256("btkit:BT" + c), { label, slots: Math.min(200, Math.max(1, slots)), created: now(), by: who });
  return "BT-" + c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8, 12);
}
function bearer(req) {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}
async function sessionFor(req, kind = "user") {
  const tok = bearer(req);
  if (!tok || tok.length < 20) return null;
  const s = await get("sess/" + await sha256(tok));
  if (!s || s.kind !== kind || s.expires < now()) return null;
  const acct = await get("acct/" + s.email);
  if (!acct || acct.revoked) return null;
  return { ...s, acct, tokHash: await sha256(tok) };
}
async function isAdmin(email) {
  const owner = env("BERRYTWIN_SUPPORT_EMAIL").toLowerCase();
  if (owner && email === owner) return "owner";
  const admins = await get("sys/admins") || [];
  const a = admins.find((x) => x.email === email);
  return a ? a.role || "admin" : null;
}
function appOnly(req) {
  const c = (req.headers.get("x-bt-client") || "").toLowerCase();
  if (/^ios-web\b/.test(c)) return /iPhone|iPod/.test(req.headers.get("user-agent") || "");
  return /^(desktop|mac|android|ios|desktop-devtools)\b/.test(c);
}
var APP_ONLY_MSG = "Sign in from the BerryTwin app (Windows, Mac or Android) or the iPhone web app at berrytwin.netlify.app/iphone. The website is a simulation \u2014 download the app at berrytwin.netlify.app/download.";
async function authRequest(body, req, forAdmin) {
  if (!forAdmin && !appOnly(req)) return json(403, { error: APP_ONLY_MSG, app_only: true });
  const email = clean(body.email, 254).toLowerCase();
  if (!isEmail(email)) return json(400, { error: "Enter a valid email address." });
  if (forAdmin && !await isAdmin(email))
    return json(403, { error: "This address is not an administrator." });
  const acct = await get("acct/" + email);
  if (acct && acct.revoked) return json(403, { error: "This account has been suspended. Contact support." });
  const rlKey = "rl/" + email, t = now();
  const hits = (await get(rlKey) || []).filter((x) => t - x < 10 * 60 * 1e3);
  if (hits.length >= 4) return json(429, { error: "Too many codes requested. Wait a few minutes and try again." });
  await set(rlKey, [...hits, t]);
  const code = String(1e5 + crypto.getRandomValues(new Uint32Array(1))[0] % 9e5);
  await set(
    "code/" + (forAdmin ? "admin/" : "") + email,
    { hash: await sha256(code + ":" + email + ":" + await pepper()), expires: t + CODE_TTL, tries: 0 }
  );
  const first = (acct && acct.name ? acct.name.split(" ")[0] : "") || "";
  const html = mailShell(forAdmin ? "Your admin sign-in code" : "Your BerryTwin sign-in code", `
<p>${first ? "Hi " + esc(first) + "," : "Hello,"}</p>
<p>Use this code to sign in${forAdmin ? " to the BerryTwin admin portal" : ""}:</p>
<p style="font:600 30px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:8px;color:${MAIL_BRAND.accent};background:#fff7f8;border:1px solid #f3e3e6;border-radius:8px;padding:14px 0;text-align:center;margin:18px 0">${code}</p>
<p>It works once and expires in 10 minutes. If you did not ask for it, you can ignore this email.</p>`);
  try {
    await sendMail({
      to: email,
      subject: `${code} is your BerryTwin ${forAdmin ? "admin " : ""}code`,
      html,
      text: `Your BerryTwin code is ${code}. It expires in 10 minutes.`
    });
  } catch (e) {
    await del("code/" + (forAdmin ? "admin/" : "") + email);
    return json(e.code === "NO_MAILER" ? 503 : 502, { error: "We could not send the email: " + e.message });
  }
  return json(200, { ok: true, isNew: !acct, sentTo: email });
}
async function authVerify(body, req, forAdmin) {
  if (!forAdmin && !appOnly(req)) return json(403, { error: APP_ONLY_MSG, app_only: true });
  const email = clean(body.email, 254).toLowerCase();
  const code = clean(body.code, 10).replace(/\D/g, "");
  const key = "code/" + (forAdmin ? "admin/" : "") + email;
  const rec = await get(key);
  if (!rec || rec.expires < now()) return json(400, { error: "This code has expired. Ask for a new one." });
  if (rec.tries >= 5) {
    await del(key);
    return json(429, { error: "Too many wrong tries. Ask for a new code." });
  }
  if (rec.hash !== await sha256(code + ":" + email + ":" + await pepper())) {
    await set(key, { ...rec, tries: rec.tries + 1 });
    return json(400, { error: "That code is not right. Check the latest email." });
  }
  await del(key);
  const t = now();
  let acct = await get("acct/" + email);
  const isNew = !acct;
  if (!acct) acct = {
    email,
    name: "",
    org: "",
    role: "farmer",
    phone: "",
    created: t,
    sign_ins: 0,
    kits: [],
    settings: { alert_email: true, units: "metric" }
  };
  if (acct.revoked) return json(403, { error: "This account has been suspended." });
  const profile = body.profile || {};
  for (const f of ["name", "org", "role", "phone"]) if (profile[f]) acct[f] = clean(profile[f], 120);
  acct.sign_ins = (acct.sign_ins || 0) + 1;
  acct.last_seen = t;
  acct.last_client = clean(body.client || req.headers.get("x-bt-client") || "web", 40);
  await set("acct/" + email, acct);
  const token = rand(32);
  const kind = forAdmin ? "admin" : "user";
  await set(
    "sess/" + await sha256(token),
    {
      email,
      kind,
      issued: t,
      expires: t + (forAdmin ? ADMIN_TTL : SESSION_TTL),
      client: acct.last_client,
      ua: clean(req.headers.get("user-agent"), 160)
    }
  );
  if (forAdmin) await audit(email, "admin sign-in");
  if (isNew && !forAdmin) {
    try {
      await sendMail({
        to: email,
        subject: "Welcome to BerryTwin",
        html: mailShell("Welcome to BerryTwin", `<p>Your account is ready.</p>
<p><b>Next steps</b></p><ol>
<li>Use the BerryTwin app (<a href="https://berrytwin.netlify.app/download/">download</a>) and enter the activation code printed inside your kit box (Account \u2192 Activate kit).</li>
<li>Hold the BOOT button on each berry for 2 seconds and pair it from the app.</li>
<li>Give the berry your phone's hotspot name and password, then start a trip.</li></ol>
<p>Questions? Reply to this email or use <a href="https://berrytwin.netlify.app/support/">Support</a>.</p>`),
        replyTo: env("BERRYTWIN_SUPPORT_EMAIL") || void 0
      });
    } catch {
    }
  }
  return json(200, {
    ok: true,
    session: token,
    isNew,
    account: publicAcct(acct),
    admin: forAdmin ? await isAdmin(email) : void 0
  });
}
function publicAcct(a) {
  return {
    email: a.email,
    name: a.name || "",
    org: a.org || "",
    role: a.role || "farmer",
    phone: a.phone || "",
    created: a.created,
    kits: a.kits || [],
    settings: a.settings || {},
    sign_ins: a.sign_ins || 0
  };
}
async function kitSlots(acct) {
  let slots = 0;
  for (const k of acct.kits || []) {
    const kit = await get("kit/" + k);
    if (kit && !kit.revoked) slots += kit.slots || PAIR_SLOTS_DEFAULT;
  }
  return slots;
}
async function devicesOf(email) {
  const keys = await list("dev/");
  const out = [];
  for (const k of keys) {
    const d = await get(k);
    if (d && d.owner === email) out.push(d);
  }
  return out;
}
function linkOf(d) {
  if (!d.last_seen) return "unknown";
  const iv = { ...DEFAULT_CONFIG, ...d.config || {} }.upload_interval_s * 1e3;
  if (d.link_lost) return "lost";
  return now() - d.last_seen > 2 * iv + 12e4 ? "lost" : "ok";
}
function publicDev(d) {
  const online = d.last_seen && now() - d.last_seen < 2 * ({ ...DEFAULT_CONFIG, ...d.config || {} }.upload_interval_s * 1e3) + 12e4;
  return {
    id: d.id,
    name: d.name,
    fw: d.fw || "",
    hw: d.hw || "",
    battery: d.battery ?? null,
    last_seen: d.last_seen || null,
    online: !!online,
    rssi: d.rssi ?? null,
    paired_at: d.paired_at,
    config: { ...DEFAULT_CONFIG, ...d.config || {} },
    cfg_ver: d.cfg_ver || 1,
    rows: d.rows || 0,
    last: d.last || null,
    fw_pending: d.fw_pending || null,
    link: linkOf(d),
    last_upload: d.last_upload || null,
    lost_since: linkOf(d) === "lost" ? d.link_lost_at || d.last_seen || null : null,
    driver_ble: d.driver_ble || null
  };
}
async function storeRows(dev, rows, via) {
  const byDay = {};
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 3) continue;
    const t = Math.round(+r[0]);
    if (!(t > 16e8 && t < now() / 1e3 + 86400)) continue;
    const row = [
      t,
      +(+r[1]).toFixed(2),
      r[2] == null ? null : +(+r[2]).toFixed(2),
      r[3] == null ? null : Math.round(+r[3]),
      r[4] == null ? null : Math.round(+r[4]),
      r[5] | 0
    ];
    (byDay[dayKey(t)] ||= []).push(row);
  }
  let added = 0, last = null;
  for (const [day, list_] of Object.entries(byDay)) {
    const key = `rd/${dev.id}/${day}`;
    const cur2 = await get(key) || [];
    const seen = new Set(cur2.map((r) => r[0]));
    for (const r of list_) if (!seen.has(r[0])) {
      cur2.push(r);
      seen.add(r[0]);
      added++;
    }
    cur2.sort((a, b) => a[0] - b[0]);
    await set(key, cur2);
    const l = cur2[cur2.length - 1];
    if (!last || l[0] > last[0]) last = l;
  }
  return { added, last, via };
}
async function readRows(id, from, to) {
  const out = [];
  const d0 = new Date(from * 1e3);
  d0.setUTCHours(0, 0, 0, 0);
  for (let d = d0.getTime() / 1e3; d <= to; d += 86400) {
    const rows = await get(`rd/${id}/${dayKey(d)}`) || [];
    for (const r of rows) if (r[0] >= from && r[0] <= to) out.push(r);
    if (out.length > 5e4) break;
  }
  return out;
}
async function checkAlerts(dev, rows) {
  const c = { ...DEFAULT_CONFIG, ...dev.config || {} };
  const found = [];
  for (const r of rows) {
    const [t, g, temp, sq] = r;
    if (g >= c.shock_bad_g) found.push({ t, kind: "shock", level: "bad", value: g, text: `Hard knock ${g} g` });
    else if (g >= c.shock_warn_g) found.push({ t, kind: "shock", level: "warn", value: g, text: `Knock ${g} g` });
    if (temp != null && temp > c.temp_hi_c) found.push({ t, kind: "temp", level: "warn", value: temp, text: `Warm: ${temp} \xB0C` });
    if (temp != null && temp < c.temp_lo_c) found.push({ t, kind: "temp", level: "warn", value: temp, text: `Too cold: ${temp} \xB0C` });
    if (sq != null && sq >= c.squeeze_bad) found.push({ t, kind: "squeeze", level: "bad", value: sq, text: `Crushed: ${sq}% squeeze` });
    else if (sq != null && sq >= c.squeeze_warn) found.push({ t, kind: "squeeze", level: "warn", value: sq, text: `Squeezed: ${sq}%` });
  }
  if (!found.length) return 0;
  const key = `alert/${dev.owner}`;
  const cur2 = await get(key) || [];
  for (const f of found.slice(-200)) cur2.push({ ...f, device: dev.id, name: dev.name, id: rand(5), read: false });
  await set(key, cur2.slice(-1e3));
  const bad = found.filter((f) => f.level === "bad");
  if (bad.length) {
    const acct = await get("acct/" + dev.owner);
    const lastMail = dev.last_alert_mail || 0;
    if (acct && acct.settings?.alert_email !== false && now() - lastMail > 3600 * 1e3) {
      dev.last_alert_mail = now();
      try {
        await sendMail({
          to: dev.owner,
          subject: `BerryTwin alert: ${dev.name} \u2014 ${bad[0].text}`,
          html: mailShell("Damage alert from your berry", `<p><b>${esc(dev.name)}</b> recorded ${bad.length} serious event(s).</p>
<ul>${bad.slice(0, 8).map((b) => `<li>${new Date(b.t * 1e3).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}: ${esc(b.text)}</li>`).join("")}</ul>
<p><a href="https://berrytwin.netlify.app/download/">Open the BerryTwin app</a> to see where it happened on the map.</p>
<p style="color:#8a6b70;font-size:12px">You can turn these emails off in Account \u2192 Settings.</p>`)
        });
      } catch {
      }
    }
  }
  return found.length;
}
async function tripReport(trip) {
  const from = Math.floor(trip.start / 1e3), to = Math.ceil((trip.end || now()) / 1e3);
  const gps = await get("gps/" + trip.id) || [];
  const devs = [];
  for (const id of trip.devices || []) {
    const d = await get("dev/" + id);
    const rows = await readRows(id, from, to);
    devs.push({
      id,
      name: d ? d.name : id,
      label: (trip.labels || {})[id] || "",
      config: { ...DEFAULT_CONFIG, ...d && d.config || {} },
      rows
    });
  }
  const near = (t) => {
    if (!gps.length) return null;
    let lo = 0, hi = gps.length - 1;
    while (lo < hi) {
      const m = lo + hi >> 1;
      if (gps[m][0] < t) lo = m + 1;
      else hi = m;
    }
    let best = gps[lo];
    if (lo > 0 && Math.abs(gps[lo - 1][0] - t) < Math.abs(best[0] - t)) best = gps[lo - 1];
    return Math.abs(best[0] - t) <= 300 ? best : null;
  };
  const events = [];
  const summary = [];
  for (const d of devs) {
    const c = d.config;
    let shocks = 0, bad = 0, peak = 0, tsum = 0, tn = 0, tmax = -99, tmin = 99, sqmax = 0, warm = 0;
    for (const r of d.rows) {
      const [t, g, temp, sq] = r;
      peak = Math.max(peak, g || 0);
      if (g >= c.shock_warn_g) {
        shocks++;
        if (g >= c.shock_bad_g) bad++;
        const p = near(t);
        events.push({
          t,
          device: d.id,
          name: d.name,
          kind: "shock",
          g,
          level: g >= c.shock_bad_g ? "bad" : "warn",
          lat: p ? p[1] : null,
          lon: p ? p[2] : null,
          speed: p ? p[3] : null
        });
      }
      if (sq != null && sq >= c.squeeze_warn) {
        sqmax = Math.max(sqmax, sq);
        const p = near(t);
        events.push({
          t,
          device: d.id,
          name: d.name,
          kind: "squeeze",
          sq,
          level: sq >= c.squeeze_bad ? "bad" : "warn",
          lat: p ? p[1] : null,
          lon: p ? p[2] : null
        });
      } else if (sq != null) sqmax = Math.max(sqmax, sq);
      if (temp != null) {
        tsum += temp;
        tn++;
        tmax = Math.max(tmax, temp);
        tmin = Math.min(tmin, temp);
        if (temp > c.temp_hi_c) warm += 1;
      }
    }
    const minutesWarm = Math.round(warm * c.log_interval_s / 60);
    const score = Math.max(0, Math.round(100 - bad * 12 - (shocks - bad) * 3 - minutesWarm * 0.5 - (sqmax >= c.squeeze_bad ? 20 : sqmax >= c.squeeze_warn ? 8 : 0)));
    summary.push({
      id: d.id,
      name: d.name,
      label: d.label,
      rows: d.rows.length,
      shocks,
      bad,
      peak_g: +peak.toFixed(2),
      temp_avg: tn ? +(tsum / tn).toFixed(1) : null,
      temp_max: tn ? tmax : null,
      temp_min: tn ? tmin : null,
      minutes_warm: minutesWarm,
      squeeze_max: sqmax,
      score,
      grade: score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D"
    });
  }
  const linkEvents = [];
  for (const d of devs) {
    const iv = d.config.upload_interval_s;
    let lostAt = null, lost = 0, offMin = 0;
    const mark = (kind, t, src) => {
      const p = near(t);
      linkEvents.push({ t, device: d.id, name: d.name, kind, src, lat: p ? p[1] : null, lon: p ? p[2] : null });
    };
    for (const r of d.rows) {
      if (r[5] & 4 && lostAt == null) {
        lostAt = r[0];
        lost++;
        mark("lost", r[0], "berry");
      }
      if (r[5] & 8 && lostAt != null) {
        const m = Math.round((r[0] - lostAt) / 60);
        offMin += m;
        mark("back", r[0], "berry");
        linkEvents[linkEvents.length - 1].minutes = m;
        lostAt = null;
      }
    }
    const syncs = (await get("sync/" + d.id) || []).map((x) => Math.floor(x / 1e3)).filter((x) => x >= from && x <= to + 600);
    for (let i = 1; i < syncs.length; i++) {
      const gap = syncs[i] - syncs[i - 1];
      if (gap > 2 * iv + 120) {
        const st = syncs[i - 1] + iv;
        if (!linkEvents.some((e) => e.device === d.id && e.kind === "lost" && Math.abs(e.t - st) < iv)) {
          lost++;
          mark("lost", st, "server");
          mark("back", syncs[i], "server");
          const m = Math.round((syncs[i] - st) / 60);
          linkEvents[linkEvents.length - 1].minutes = m;
          offMin += m;
        }
      }
    }
    if (lostAt != null) offMin += Math.round((to - lostAt) / 60);
    const sm = summary.find((x) => x.id === d.id);
    if (sm) {
      sm.lost_count = lost;
      sm.offline_minutes = offMin;
    }
  }
  linkEvents.sort((a, b) => a.t - b.t);
  events.sort((a, b) => a.t - b.t);
  let km = 0;
  for (let i = 1; i < gps.length; i++) km += hav(gps[i - 1][1], gps[i - 1][2], gps[i][1], gps[i][2]);
  return {
    trip: publicTrip(trip),
    gps,
    devices: devs.map((d) => ({ id: d.id, name: d.name, label: d.label, rows: d.rows })),
    events,
    summary,
    link_events: linkEvents,
    distance_km: +km.toFixed(1),
    method: "Score = 100 \u2212 12 per hard knock \u2212 3 per knock \u2212 0.5 per warm minute \u2212 squeeze penalty (8 warn / 20 bad). Limits are each berry's own settings; they are starting guesses until calibrated."
  };
}
function publicTripForDriver(t) {
  return { id: t.id, name: t.name, from: t.from, to: t.to, crop: t.crop, vehicle: t.vehicle, start: t.start, end: t.end || null, status: t.end ? "done" : "live" };
}
function driverDev(d) {
  const p = publicDev(d);
  return {
    id: p.id,
    name: p.name,
    online: p.online,
    last_seen: p.last_seen,
    battery: p.battery,
    fw: p.fw,
    link: p.link,
    last_upload: p.last_upload,
    lost_since: p.lost_since,
    unsent_hint: null
  };
}
var MSG_LANGS = ["en", "hi", "bn", "mr", "te", "ta", "gu", "ur", "kn", "or", "ml", "pa", "as"];
function detectLang(text) {
  const S = [
    ["gu", /[\u0A80-\u0AFF]/],
    ["pa", /[\u0A00-\u0A7F]/],
    ["or", /[\u0B00-\u0B7F]/],
    ["ta", /[\u0B80-\u0BFF]/],
    ["te", /[\u0C00-\u0C7F]/],
    ["kn", /[\u0C80-\u0CFF]/],
    ["ml", /[\u0D00-\u0D7F]/],
    ["bn", /[\u0980-\u09FF]/],
    ["ur", /[\u0600-\u06FF]/],
    ["hi", /[\u0900-\u097F]/]
  ];
  for (const [l, re] of S) if (re.test(text)) return l;
  return "en";
}
async function translate(text, from, to) {
  if (!text || from === to) return text;
  const key = "tr/" + await sha256(from + ">" + to + ":" + text);
  const hit = await get(key);
  if (hit) return hit.t;
  try {
    const u = new URL("https://api.mymemory.translated.net/get");
    u.searchParams.set("q", text.slice(0, 480));
    u.searchParams.set("langpair", from + "|" + to);
    const de = env("BREVO_SENDER_EMAIL");
    if (de) u.searchParams.set("de", de);
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 6e3);
    const r = await fetch(u, { signal: ctl.signal });
    clearTimeout(tm);
    const j = await r.json();
    let out = j?.responseData?.translatedText;
    if (!out || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE PAIR/i.test(out) || +j?.responseStatus >= 400) return null;
    out = String(out).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    await set(key, { t: out, at: now() });
    return out;
  } catch {
    return null;
  }
}
async function msgIn(m, lang) {
  if (!lang || m.lang === lang) return { ...m, shown: m.text, translated: false };
  if (!(m.tr && m.tr[lang])) {
    const tr = await translate(m.text, m.lang || "en", lang);
    if (tr) {
      m.tr = { ...m.tr || {}, [lang]: tr };
      m._dirty = true;
    }
  }
  const shown = m.tr?.[lang];
  return { ...m, shown: shown || m.text, translated: !!shown };
}
function msgOut(m) {
  const { _dirty, tr, ...rest } = m;
  return rest;
}
async function readMessages(tripId) {
  return await get("msg/" + tripId) || [];
}
async function addMessage(trip, from, text, lang, quick) {
  const list2 = await readMessages(trip.id);
  const m = {
    id: rand(6),
    t: now(),
    from,
    text,
    lang: MSG_LANGS.includes(lang) ? lang : detectLang(text),
    quick: quick || null,
    read_owner: from === "owner",
    read_driver: from === "driver"
  };
  const other = from === "owner" ? trip.driver?.lang || "en" : trip.owner_lang || "en";
  if (other !== m.lang) {
    const tr = await translate(text, m.lang, other);
    if (tr) m.tr = { [other]: tr };
  }
  list2.push(m);
  await set("msg/" + trip.id, list2.slice(-500));
  return m;
}
async function listFor(trip, side, lang, since) {
  const list2 = await readMessages(trip.id);
  let dirty = false, out = [];
  const view = since ? list2.filter((m) => m.t > since) : list2.slice(-100);
  for (const m of view) {
    const x = await msgIn(m, lang);
    if (m._dirty) {
      dirty = true;
      delete m._dirty;
    }
    out.push(msgOut(x));
  }
  for (const m of list2) {
    if (side === "owner" && m.from === "driver" && !m.read_owner) {
      m.read_owner = now();
      dirty = true;
    }
    if (side === "driver" && m.from === "owner" && !m.read_driver) {
      m.read_driver = now();
      dirty = true;
    }
  }
  if (dirty) await set("msg/" + trip.id, list2);
  return out;
}
async function unreadFor(tripId, side) {
  const list2 = await readMessages(tripId);
  return list2.filter((m) => side === "owner" ? m.from === "driver" && !m.read_owner : m.from === "owner" && !m.read_driver).length;
}
async function addGps(t, points) {
  const pts = (Array.isArray(points) ? points : []).slice(0, 5e3).map((p) => [Math.round(+p[0]), +(+p[1]).toFixed(6), +(+p[2]).toFixed(6), p[3] == null ? null : +(+p[3]).toFixed(1), p[4] == null ? null : Math.round(+p[4])]).filter((p) => p[0] > 16e8 && Math.abs(p[1]) <= 90 && Math.abs(p[2]) <= 180);
  const cur2 = await get("gps/" + t.id) || [];
  const seen = new Set(cur2.map((p) => p[0]));
  for (const p of pts) if (!seen.has(p[0])) cur2.push(p);
  cur2.sort((a, b) => a[0] - b[0]);
  await set("gps/" + t.id, cur2);
  t.points = cur2.length;
  return cur2.length;
}
function hav(a, b, c, d) {
  const R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function publicTrip(t) {
  return {
    id: t.id,
    name: t.name,
    crop: t.crop,
    from: t.from,
    to: t.to,
    vehicle: t.vehicle,
    driver_name: t.driver_name || (typeof t.driver === "string" ? t.driver : t.driver?.name) || "",
    devices: t.devices || [],
    labels: t.labels || {},
    start: t.start,
    end: t.end || null,
    status: t.end ? "done" : "live",
    notes: t.notes || "",
    points: t.points || 0,
    owner: t.owner,
    share: t.share || null,
    driver: t.driver ? { name: t.driver.name || "", phone: t.driver.phone || "", joined: t.driver.joined || null, last_gps: t.driver.last_gps || null, code: t.driver.code || null } : null
  };
}
var RELEASE_DEFAULT = {
  desktop: { version: "2.1.0", min: "2.0.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-Setup-2.1.0.exe", sha256: "", notes: "Windows installer" },
  android: { version: "2.1.0", min: "2.0.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-2.1.0.apk", sha256: "", notes: "Android app (APK)" },
  ios: { version: "2.1.0", min: "2.0.0", url: "https://berrytwin.netlify.app/iphone/", notes: "iPhone web app: open in Safari, Add to Home Screen" },
  mac: { version: "2.1.0", min: "2.0.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-2.1.0-mac.dmg", sha256: "", notes: "Mac app (Apple Silicon and Intel)" },
  driver_android: { version: "2.1.0", min: "2.1.0", url: "https://github.com/RKTHEGOAT837/berrytwin/releases/download/v2.1.0/BerryTwin-Driver-2.1.0.apk", sha256: "", notes: "Driver app (APK)" },
  driver_ios: { version: "2.1.0", min: "2.1.0", url: "https://berrytwin.netlify.app/iphone/driver/", notes: "iPhone web app for drivers" },
  web: { version: VERSION, min: "2.0.0" },
  notice: null
};
var ORIGIN = "";
async function releases() {
  const out = { ...RELEASE_DEFAULT };
  for (const src of [await staticReleases(), await get("sys/releases") || {}]) {
    for (const [k, v] of Object.entries(src || {})) {
      if (v && typeof v === "object" && v.version && out[k] && out[k].version) {
        if (cmpVer(out[k].version, v.version) <= 0) out[k] = { ...out[k], ...v };
      } else out[k] = v;
    }
  }
  return out;
}
async function staticReleases() {
  try {
    const r = await fetch(ORIGIN + "/releases.json", { cache: "no-store" });
    if (r.ok) return await r.json();
  } catch {
  }
  return {};
}
async function staticFirmware() {
  try {
    const r = await fetch(ORIGIN + "/firmware/stable.json", { cache: "no-store" });
    if (!r.ok) return [];
    const j = await r.json();
    return (j.releases || []).map((f) => ({ ...f, static: true }));
  } catch {
    return [];
  }
}
async function latestFirmware(channel = "stable", model = "bt-c3") {
  const list_ = [...await get("fw/index") || [], ...await staticFirmware()];
  const ok = list_.filter((f) => f.model === model && !f.withdrawn && (channel === "beta" ? true : f.channel === "stable"));
  ok.sort((a, b) => cmpVer(b.version, a.version));
  return ok[0] || null;
}
var core_default = async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "") || "/";
  const method = req.method;
  ORIGIN = url.origin;
  let body = {};
  const ctype = req.headers.get("content-type") || "";
  if (method !== "GET" && method !== "HEAD" && ctype.includes("json")) {
    try {
      body = await req.json();
    } catch {
      return json(400, { error: "Body is not valid JSON." });
    }
  }
  try {
    return await route(req, url, path, method, body, context);
  } catch (e) {
    console.error("api error", path, e);
    return json(500, { error: "Server error: " + clean(e.message, 200) });
  }
};
async function route(req, url, path, method, body, context) {
  if (path === "/" || path === "/health") {
    return json(200, {
      ok: true,
      service: "berrytwin-api",
      version: VERSION,
      code: globalThis.__btCode || "built-in",
      mailer: env("BREVO_API_KEY") && env("BREVO_SENDER_EMAIL") ? "brevo" : null,
      time: now()
    });
  }
  if (method === "POST" && path === "/auth/request") return authRequest(body, req, false);
  if (method === "POST" && path === "/auth/verify") return authVerify(body, req, false);
  if (method === "POST" && path === "/admin/auth/request") return authRequest(body, req, true);
  if (method === "POST" && path === "/admin/auth/verify") return authVerify(body, req, true);
  if (method === "GET" && path === "/app/latest") {
    const rel = await releases();
    const plat = clean(url.searchParams.get("platform"), 16) || "web";
    const running = clean(url.searchParams.get("v"), 20);
    const r = rel[plat] || rel.web;
    return json(200, {
      ok: true,
      platform: plat,
      latest: r.version,
      min: r.min || "",
      url: r.url || "",
      sha256: r.sha256 || "",
      notes: r.notes || "",
      notice: rel.notice || null,
      update: running ? cmpVer(running, r.version) < 0 : false,
      required: running && r.min ? cmpVer(running, r.min) < 0 : false
    });
  }
  if (method === "GET" && path === "/firmware/latest") {
    const fw = await latestFirmware(
      clean(url.searchParams.get("channel"), 10) || "stable",
      clean(url.searchParams.get("model"), 20) || "bt-c3"
    );
    const running = clean(url.searchParams.get("v"), 20);
    if (!fw) return json(200, { ok: true, firmware: null });
    return json(200, {
      ok: true,
      update: running ? cmpVer(running, fw.version) < 0 : null,
      firmware: {
        version: fw.version,
        model: fw.model,
        channel: fw.channel,
        size: fw.size,
        sha256: fw.sha256,
        notes: fw.notes,
        published: fw.published,
        url: "/api/firmware/file/" + encodeURIComponent(fw.version)
      }
    });
  }
  let m;
  if (method === "GET" && (m = path.match(/^\/firmware\/file\/([0-9A-Za-z.\-]+)$/))) {
    const bin = await db().get("fwbin/" + m[1], { type: "arrayBuffer" });
    if (!bin) {
      const st = (await staticFirmware()).find((f) => f.version === m[1]);
      if (st) return Response.redirect(url.origin + st.file, 302);
      return json(404, { error: "No such firmware." });
    }
    return new Response(bin, { headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="berrytwin-${m[1]}.bin"`,
      "cache-control": "public, max-age=3600"
    } });
  }
  if (method === "POST" && path === "/support") {
    const name = clean(body.name, 100), email2 = clean(body.email, 254).toLowerCase();
    const topic = clean(body.topic, 60) || "General", message = clean(body.message, 4e3);
    if (!isEmail(email2) || message.length < 5) return json(400, { error: "Add your email and a message." });
    const ip = context?.ip || "x";
    const rk = "rl/support/" + await sha256(ip);
    const hits = (await get(rk) || []).filter((x) => now() - x < 3600 * 1e3);
    if (hits.length >= 5) return json(429, { error: "Too many messages. Try again in an hour." });
    await set(rk, [...hits, now()]);
    const id = "T" + Date.now().toString(36).toUpperCase();
    await set("ticket/" + id, { id, name, email: email2, topic, message, t: now(), status: "open", replies: [] });
    const owner = env("BERRYTWIN_SUPPORT_EMAIL");
    let forwarded = false, acked = false;
    if (owner) {
      try {
        await sendMail({
          to: owner,
          replyTo: email2,
          subject: `[BerryTwin ${id}] ${topic} \u2014 ${name || email2}`,
          html: mailShell("New support message", `<p><b>From:</b> ${esc(name)} &lt;${esc(email2)}&gt;<br><b>Topic:</b> ${esc(topic)}<br><b>Ticket:</b> ${id}</p>
${mailQuote(esc(message))}`)
        });
        forwarded = true;
      } catch {
      }
    }
    try {
      await sendMail({
        to: email2,
        subject: `We got your message (${id})`,
        html: mailShell("Thanks \u2014 we've got your message", `<p>Hi ${esc(name || "there")},</p><p>Your ticket number is <b>${id}</b>. We usually reply within one working day.</p>
${mailQuote(esc(message))}`)
      });
      acked = true;
    } catch {
    }
    return json(200, { ok: true, ticket: id, forwarded, acked });
  }
  if (method === "GET" && path === "/shop/products") {
    return json(200, { ok: true, products: (await products()).filter((p) => p.active !== false), currency: "INR" });
  }
  if (method === "POST" && path === "/shop/orders") {
    const name = clean(body.name, 100), email2 = clean(body.email, 254).toLowerCase(), phone = clean(body.phone, 20).replace(/[^0-9+ ]/g, "");
    const org = clean(body.org, 120), address = clean(body.address, 400), city = clean(body.city, 80), state = clean(body.state, 60);
    const pincode = clean(body.pincode, 6).replace(/\D/g, ""), gst = clean(body.gst, 15).toUpperCase(), notes = clean(body.notes, 1e3);
    if (!name || !isEmail(email2)) return json(400, { error: "Add your name and email." });
    if (phone.replace(/\D/g, "").length < 10) return json(400, { error: "Add a 10-digit mobile number." });
    if (!address || !city || pincode.length !== 6) return json(400, { error: "Add the delivery address, city and 6-digit PIN code." });
    const cat = await products();
    const items = [];
    for (const it of Array.isArray(body.items) ? body.items.slice(0, 10) : []) {
      const p = cat.find((x) => x.id === it.id && x.active !== false), qty = Math.min(50, Math.max(0, parseInt(it.qty) || 0));
      if (p && qty) items.push({ id: p.id, name: p.name, berries: p.berries, price: p.price, qty });
    }
    if (!items.length) return json(400, { error: "Choose at least one kit." });
    const ip = context?.ip || "x", rk = "rl/order/" + await sha256(ip);
    const hits = (await get(rk) || []).filter((x) => now() - x < 3600 * 1e3);
    if (hits.length >= 5) return json(429, { error: "Too many orders from here. Try again in an hour, or write to support." });
    await set(rk, [...hits, now()]);
    const id = "BT" + Date.now().toString(36).toUpperCase().slice(-6) + rand(1).toUpperCase().slice(0, 2);
    const total = items.reduce((t, i) => t + i.price * i.qty, 0);
    const o = { id, t: now(), status: "new", items, total, name, email: email2, phone, org, address, city, state, pincode, gst, notes, history: [{ t: now(), status: "new", by: "customer" }] };
    await set("order/" + id, o);
    await audit(email2, "shop.order", `${id} ${items.map((i) => i.qty + "\xD7" + i.id).join(", ")} ${inr(total)}`);
    let mailed = false;
    const owner = env("BERRYTWIN_SUPPORT_EMAIL");
    if (owner) {
      try {
        await sendMail({
          to: owner,
          replyTo: email2,
          subject: `[BerryTwin order ${id}] ${inr(total)} \u2014 ${name}${org ? " (" + org + ")" : ""}`,
          html: mailShell("New order request", `<p><b>${esc(name)}</b>${org ? " \xB7 " + esc(org) : ""}<br>${esc(email2)} \xB7 ${esc(phone)}<br>${esc(address)}, ${esc(city)}${state ? ", " + esc(state) : ""} ${esc(pincode)}${gst ? "<br>GSTIN " + esc(gst) : ""}</p>${orderTable(o)}${notes ? mailQuote(esc(notes)) : ""}<p>Confirm it in the admin portal \u2192 Orders. When you mark it Paid or Shipped, the customer gets their kit code automatically.</p>`)
        });
      } catch {
      }
    }
    try {
      await sendMail({
        to: email2,
        subject: `Your BerryTwin order ${id}`,
        html: mailShell("Thanks \u2014 we've got your order", `<p>Hi ${esc(name.split(" ")[0])},</p><p>Your order number is <b>${id}</b>. We'll confirm it within one working day and send you the payment details (UPI or bank transfer).</p>${orderTable(o)}<p>Each kit comes with access to all the BerryTwin apps. Once it is on its way, you'll get your <b>kit code</b> by email \u2014 enter it in the app under Account \u2192 Kit.</p><p>You can check your order at <a href="https://berrytwin.netlify.app/pages/shop/?order=${id}">berrytwin.netlify.app/pages/shop</a>.</p>`)
      });
      mailed = true;
    } catch {
    }
    return json(200, { ok: true, order: publicOrder(o), mailed });
  }
  if (method === "POST" && path === "/shop/orders/status") {
    const o = await get("order/" + clean(body.id, 16).toUpperCase());
    if (!o || o.email !== clean(body.email, 254).toLowerCase()) return json(404, { error: "No order with that number and email." });
    return json(200, { ok: true, order: publicOrder(o) });
  }
  if (method === "GET" && (m = path.match(/^\/share\/([0-9a-f]{20})$/))) {
    const sh = await get("share/" + m[1]);
    const t = sh && await get("trip/" + sh.trip);
    if (!t || t.share !== m[1]) return json(404, { error: "This link was turned off." });
    const rep = await tripReport(t);
    rep.trip.owner = void 0;
    return json(200, { ok: true, shared: true, ...rep });
  }
  if (method === "POST" && path === "/devices/claim") {
    const id = clean(body.id, 20).toLowerCase(), code = clean(body.code, 6), tok = clean(body.token, 80);
    if (!/^[0-9a-f]{12}$/.test(id) || !/^\d{6}$/.test(code) || tok.length < 16) return json(400, { error: "bad claim" });
    const rk = "rl/claim/" + id;
    const hits = (await get(rk) || []).filter((x) => now() - x < 3600 * 1e3);
    if (hits.length >= 10) return json(429, { error: "too many claims" });
    await set(rk, [...hits, now()]);
    await set("claim/" + code, { id, token_hash: await sha256(tok), fw: clean(body.fw, 20), hw: clean(body.hw, 20), t: now() });
    return json(200, { ok: true });
  }
  if (method === "POST" && path === "/ingest") {
    const id = clean(req.headers.get("x-device-id"), 20).toLowerCase();
    const tok = bearer(req);
    if (!/^[0-9a-f]{12}$/.test(id) || !tok) return json(401, { error: "device auth missing" });
    const dev = await get("dev/" + id);
    if (!dev || !dev.owner) return json(403, { error: "not paired", needs_pairing: true });
    if (dev.token_hash !== await sha256(tok)) return json(403, { error: "bad device token", needs_pairing: true });
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, MAX_ROWS) : [];
    const res = await storeRows(dev, rows, "hotspot");
    dev.last_seen = now();
    dev.fw = clean(body.fw, 20) || dev.fw;
    dev.hw = clean(body.hw, 20) || dev.hw;
    if (body.bat != null) dev.battery = Math.round(+body.bat);
    if (body.rssi != null) dev.rssi = Math.round(+body.rssi);
    dev.rows = (dev.rows || 0) + res.added;
    if (res.last) dev.last = res.last;
    const alerts = await checkAlerts(dev, rows);
    dev.last_upload = now();
    dev.link_lost = false;
    dev.link_lost_at = null;
    const syncs = await get("sync/" + id) || [];
    syncs.push(now());
    await set("sync/" + id, syncs.slice(-3e3));
    await set("dev/" + id, dev);
    if (dev.fw_pending && dev.fw === dev.fw_pending.version) {
      dev.fw_pending = null;
      dev.fw_updated = now();
      await set("dev/" + id, dev);
    }
    const fw = await latestFirmware(dev.channel || "stable", dev.hw || "bt-c3");
    return json(200, {
      ok: true,
      accepted: res.added,
      alerts,
      time: Math.floor(now() / 1e3),
      ota: dev.fw_pending ? { version: dev.fw_pending.version, url: dev.fw_pending.url, sha256: dev.fw_pending.sha256, size: dev.fw_pending.size } : void 0,
      cfg_ver: dev.cfg_ver || 1,
      config: { ...DEFAULT_CONFIG, ...dev.config || {} },
      fw_latest: fw ? fw.version : null,
      fw_update: fw && dev.fw ? cmpVer(dev.fw, fw.version) < 0 : false
    });
  }
  if (method === "POST" && path === "/driver/join") {
    const code = clean(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const ip = context?.ip || "x";
    const rk = "rl/drv/" + await sha256(ip);
    const hits = (await get(rk) || []).filter((x) => now() - x < 10 * 60 * 1e3);
    if (hits.length >= 10) return json(429, { error: "Too many tries. Wait 10 minutes." });
    await set(rk, [...hits, now()]);
    const dc = code.length === 6 ? await get("dcode/" + code) : null;
    const trip = dc && await get("trip/" + dc.trip);
    if (!trip || trip.end || !trip.driver || trip.driver.code !== code) return json(404, { error: "That trip code is not valid. Ask the owner for the code." });
    const token = "drv_" + rand(28);
    trip.driver = { ...trip.driver, name: clean(body.name, 60) || trip.driver.name || "", phone: clean(body.phone, 20).replace(/[^0-9+ ]/g, "") || trip.driver.phone || "", lang: MSG_LANGS.includes(body.lang) ? body.lang : trip.driver.lang || "en", joined: now(), token_hash: await sha256(token) };
    await set("trip/" + trip.id, trip);
    await set("drv/" + await sha256(token), { trip: trip.id, owner: trip.owner, issued: now() });
    return json(200, { ok: true, driver_token: token, trip: publicTripForDriver(trip) });
  }
  if (path.startsWith("/driver/")) {
    const tok = bearer(req);
    const rec = tok.startsWith("drv_") ? await get("drv/" + await sha256(tok)) : null;
    const trip = rec && await get("trip/" + rec.trip);
    if (!trip || !trip.driver || trip.driver.token_hash !== await sha256(tok)) return json(401, { error: "This trip is no longer active on this phone.", signin: true });
    if (path === "/driver/trip" && method === "GET") {
      const devices = [];
      for (const id of trip.devices || []) {
        const d = await get("dev/" + id);
        if (d) devices.push({ ...driverDev(d), label: (trip.labels || {})[id] || "" });
      }
      const lang = clean(url.searchParams.get("lang"), 5);
      if (MSG_LANGS.includes(lang) && trip.driver.lang !== lang) {
        trip.driver.lang = lang;
        await set("trip/" + trip.id, trip);
      }
      const own = await get("acct/" + trip.owner);
      return json(200, {
        ok: true,
        trip: publicTripForDriver(trip),
        devices,
        server_time: now(),
        upload_interval_s: DEFAULT_CONFIG.upload_interval_s,
        unread: await unreadFor(trip.id, "driver"),
        owner: { name: own?.name || "", org: own?.org || "" },
        phone: trip.driver.phone || ""
      });
    }
    if (path === "/driver/messages" && method === "GET") {
      const lang = MSG_LANGS.includes(clean(url.searchParams.get("lang"), 5)) ? clean(url.searchParams.get("lang"), 5) : trip.driver.lang || "en";
      const msgs = await listFor(trip, "driver", lang, +url.searchParams.get("since") || 0);
      return json(200, { ok: true, messages: msgs, lang, ended: !!trip.end });
    }
    if (trip.end) return json(410, { error: "The owner has ended this trip.", ended: true });
    if (path === "/driver/messages" && method === "POST") {
      const text = clean(body.text, 500);
      if (!text) return json(400, { error: "Write a message first." });
      const lang = MSG_LANGS.includes(body.lang) ? body.lang : detectLang(text);
      if (MSG_LANGS.includes(lang)) trip.driver.lang = trip.driver.lang || lang;
      const m2 = await addMessage(trip, "driver", text, lang, clean(body.quick, 30));
      trip.driver.last_msg = now();
      await set("trip/" + trip.id, trip);
      const ak = "alert/" + trip.owner;
      const al = await get(ak) || [];
      al.push({ t: Math.floor(now() / 1e3), kind: "message", level: "info", text: `${trip.driver.name || "Driver"}: ${(m2.tr?.en || text).slice(0, 140)}`, trip: trip.id, name: trip.name, id: rand(5), read: false });
      await set(ak, al.slice(-1e3));
      return json(200, { ok: true, message: msgOut({ ...m2, shown: m2.text, translated: false }) });
    }
    if (path === "/driver/profile" && method === "POST") {
      if (body.name != null) trip.driver.name = clean(body.name, 60);
      if (body.phone != null) trip.driver.phone = clean(body.phone, 20).replace(/[^0-9+ ]/g, "");
      if (MSG_LANGS.includes(body.lang)) trip.driver.lang = body.lang;
      await set("trip/" + trip.id, trip);
      return json(200, { ok: true, name: trip.driver.name, phone: trip.driver.phone, lang: trip.driver.lang || "en" });
    }
    if (path === "/driver/gps" && method === "POST") {
      const n = await addGps(trip, body.points);
      trip.driver.last_gps = now();
      await set("trip/" + trip.id, trip);
      return json(200, { ok: true, points: n });
    }
    if ((m = path.match(/^\/driver\/upload\/([0-9a-f]{12})$/)) && method === "POST") {
      if (!(trip.devices || []).includes(m[1])) return json(403, { error: "That berry is not on this trip." });
      const dev = await get("dev/" + m[1]);
      if (!dev) return json(404, { error: "Berry not found." });
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, 2e4) : [];
      const res = await storeRows(dev, rows, "driver-bluetooth");
      dev.rows = (dev.rows || 0) + res.added;
      if (res.last) dev.last = res.last;
      if (body.fw) dev.fw = clean(body.fw, 20);
      if (body.bat != null) dev.battery = Math.round(+body.bat);
      dev.last_seen = now();
      const alerts = await checkAlerts(dev, rows);
      await set("dev/" + dev.id, dev);
      return json(200, { ok: true, accepted: res.added, alerts });
    }
    if (path === "/driver/ble" && method === "POST") {
      const id = clean(body.device_id, 12);
      if (!(trip.devices || []).includes(id)) return json(403, { error: "That berry is not on this trip." });
      const dev = await get("dev/" + id);
      if (!dev) return json(404, { error: "Berry not found." });
      dev.driver_ble = { connected: !!body.connected, t: now(), rssi: body.rssi ?? null };
      if (body.bat != null) dev.battery = Math.round(+body.bat);
      await set("dev/" + id, dev);
      return json(200, { ok: true });
    }
    if (path === "/driver/leave" && method === "POST") {
      trip.driver.token_hash = null;
      trip.driver.left = now();
      await set("trip/" + trip.id, trip);
      await del("drv/" + await sha256(tok));
      return json(200, { ok: true });
    }
    return json(404, { error: "Not found" });
  }
  if (path.startsWith("/admin/")) return adminRoute(req, url, path, method, body);
  const s = await sessionFor(req, "user");
  if (!s) return json(401, { error: "Please sign in again.", signin: true });
  const me = s.acct;
  const email = me.email;
  if (path === "/me" && method === "GET") {
    const slots = await kitSlots(me);
    const devs = await devicesOf(email);
    const rel = await releases();
    return json(200, {
      ok: true,
      account: publicAcct(me),
      slots,
      paired: devs.length,
      notice: rel.notice || null,
      admin: !!await isAdmin(email)
    });
  }
  if (path === "/me" && method === "POST") {
    for (const f of ["name", "org", "role", "phone"]) if (body[f] != null) me[f] = clean(body[f], 120);
    if (body.settings && typeof body.settings === "object") {
      me.settings = {
        ...me.settings || {},
        alert_email: body.settings.alert_email !== void 0 ? !!body.settings.alert_email : me.settings?.alert_email,
        weekly_email: body.settings.weekly_email !== void 0 ? !!body.settings.weekly_email : me.settings?.weekly_email,
        units: body.settings.units === "imperial" ? "imperial" : "metric"
      };
    }
    await set("acct/" + email, me);
    return json(200, { ok: true, account: publicAcct(me) });
  }
  if (path === "/signout" && method === "POST") {
    await del("sess/" + s.tokHash);
    return json(200, { ok: true });
  }
  if (path === "/sessions" && method === "GET") {
    const out = [];
    for (const k of await list("sess/")) {
      const x = await get(k);
      if (x && x.email === email && x.kind === "user" && x.expires > now())
        out.push({ id: k.slice(5, 17), client: x.client, ua: x.ua, issued: x.issued, current: k === "sess/" + s.tokHash });
    }
    return json(200, { ok: true, sessions: out });
  }
  if (path === "/sessions/signout-others" && method === "POST") {
    let n = 0;
    for (const k of await list("sess/")) {
      const x = await get(k);
      if (x && x.email === email && k !== "sess/" + s.tokHash) {
        await del(k);
        n++;
      }
    }
    return json(200, { ok: true, signed_out: n });
  }
  if (path === "/kit/activate" && method === "POST") {
    const code = clean(body.code, 40).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 8) return json(400, { error: "Enter the activation code from inside the kit box." });
    const h = await sha256("btkit:" + code);
    const kit = await get("kit/" + h);
    if (!kit || kit.revoked) return json(404, { error: "That code is not valid. Check the card in the kit box." });
    if (kit.owner && kit.owner !== email) return json(409, { error: "This kit is already activated on another account." });
    if (!kit.owner) {
      kit.owner = email;
      kit.activated = now();
      await set("kit/" + h, kit);
      await audit(email, "kit activated", kit.label || h.slice(0, 8));
    }
    me.kits = Array.from(/* @__PURE__ */ new Set([...me.kits || [], h]));
    await set("acct/" + email, me);
    return json(200, { ok: true, slots: await kitSlots(me), kit: { label: kit.label, slots: kit.slots } });
  }
  if (path === "/devices" && method === "GET") {
    return json(200, { ok: true, devices: (await devicesOf(email)).map(publicDev), slots: await kitSlots(me) });
  }
  if (path === "/devices/pair" && method === "POST") {
    const id = clean(body.device_id, 20).toLowerCase().replace(/[^0-9a-f]/g, "");
    const tok = clean(body.token, 80);
    if (id.length !== 12 || tok.length < 16) return json(400, { error: "Could not read the berry's ID. Hold BOOT for 2 s and try again." });
    const slots = await kitSlots(me);
    if (!slots) return json(403, { error: "Activate your kit first (Account \u2192 Activate kit).", needs_activation: true });
    const mine = await devicesOf(email);
    let dev = await get("dev/" + id);
    if (dev && dev.owner && dev.owner !== email) return json(409, { error: "This berry belongs to another account. Ask its owner to remove it first." });
    if (!dev || !dev.owner) {
      if (mine.length >= slots) return json(403, { error: `Your kit allows ${slots} berries. Remove one first.` });
    }
    dev = {
      ...dev || {},
      id,
      owner: email,
      name: clean(body.name, 40) || dev?.name || "Berry " + id.slice(-4).toUpperCase(),
      token_hash: await sha256(tok),
      paired_at: now(),
      fw: clean(body.fw, 20) || dev?.fw || "",
      hw: clean(body.hw, 20) || "bt-c3",
      config: dev?.config || {},
      cfg_ver: dev?.cfg_ver || 1
    };
    await set("dev/" + id, dev);
    await audit(email, "berry paired", id);
    return json(200, { ok: true, device: publicDev(dev) });
  }
  if (path === "/devices/pair-code" && method === "POST") {
    const code = clean(body.code, 10).replace(/\D/g, "");
    const c = code.length === 6 ? await get("claim/" + code) : null;
    if (!c || now() - c.t > 20 * 60 * 1e3) return json(404, { error: `That code isn't valid (yet). Make sure the berry has connected to the hotspot \u2014 the setup page says "Connected" \u2014 and try again. Codes last 20 minutes.` });
    const slots = await kitSlots(me);
    if (!slots) return json(403, { error: "Activate your kit first (Account \u2192 Activate kit).", needs_activation: true });
    const mine = await devicesOf(email);
    let dev = await get("dev/" + c.id);
    if (dev && dev.owner && dev.owner !== email) return json(409, { error: "This berry belongs to another account. Ask its owner to remove it first." });
    if ((!dev || !dev.owner) && mine.length >= slots) return json(403, { error: `Your kit allows ${slots} berries. Remove one first.` });
    dev = {
      ...dev || {},
      id: c.id,
      owner: email,
      name: clean(body.name, 40) || dev?.name || "Berry " + c.id.slice(-4).toUpperCase(),
      token_hash: c.token_hash,
      paired_at: now(),
      fw: c.fw || dev?.fw || "",
      hw: c.hw || "bt-c3",
      config: dev?.config || {},
      cfg_ver: dev?.cfg_ver || 1
    };
    await set("dev/" + c.id, dev);
    await del("claim/" + code);
    await audit(email, "berry paired (Wi-Fi code)", c.id);
    return json(200, { ok: true, device: publicDev(dev) });
  }
  if (m = path.match(/^\/devices\/([0-9a-f]{12})(\/.*)?$/)) {
    const id = m[1], sub = m[2] || "";
    const dev = await get("dev/" + id);
    if (!dev || dev.owner !== email) return json(404, { error: "Berry not found on your account." });
    if (!sub && method === "GET") return json(200, { ok: true, device: publicDev(dev) });
    if (!sub && method === "POST") {
      if (body.name) dev.name = clean(body.name, 40);
      if (body.channel) dev.channel = body.channel === "beta" ? "beta" : "stable";
      await set("dev/" + id, dev);
      return json(200, { ok: true, device: publicDev(dev) });
    }
    if (sub === "/config" && method === "POST") {
      const c = { ...DEFAULT_CONFIG, ...dev.config || {} };
      for (const [k, v] of Object.entries(body.config || {})) {
        if (!(k in DEFAULT_CONFIG)) continue;
        if (k === "led") c.led = !!v;
        else if (isFinite(+v)) c[k] = +v;
      }
      c.log_interval_s = Math.min(3600, Math.max(5, Math.round(c.log_interval_s)));
      c.upload_interval_s = Math.min(86400, Math.max(60, Math.round(c.upload_interval_s)));
      dev.config = c;
      dev.cfg_ver = (dev.cfg_ver || 1) + 1;
      await set("dev/" + id, dev);
      return json(200, { ok: true, device: publicDev(dev), note: "The berry picks this up the next time it reaches the hotspot, or at once over Bluetooth." });
    }
    if (sub === "/readings" && method === "GET") {
      const to = +url.searchParams.get("to") || Math.floor(now() / 1e3);
      const from = +url.searchParams.get("from") || to - 86400;
      return json(200, {
        ok: true,
        rows: await readRows(id, from, Math.min(to, from + 31 * 86400)),
        columns: ["t", "g", "temp_c", "squeeze_pct", "battery_pct", "flags"]
      });
    }
    if (sub === "/upload" && method === "POST") {
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, 2e4) : [];
      const res = await storeRows(dev, rows, "bluetooth");
      dev.rows = (dev.rows || 0) + res.added;
      if (res.last) dev.last = res.last;
      if (body.fw) dev.fw = clean(body.fw, 20);
      if (body.bat != null) dev.battery = Math.round(+body.bat);
      dev.last_seen = now();
      const alerts = await checkAlerts(dev, rows);
      await set("dev/" + id, dev);
      return json(200, { ok: true, accepted: res.added, alerts });
    }
    if (sub === "/ota-wifi" && method === "POST") {
      if (body.cancel) {
        dev.fw_pending = null;
        await set("dev/" + id, dev);
        return json(200, { ok: true, device: publicDev(dev) });
      }
      const fw = await latestFirmware(dev.channel || "stable", dev.hw || "bt-c3");
      if (!fw) return json(404, { error: "No firmware published yet." });
      if (dev.fw && cmpVer(dev.fw, fw.version) >= 0) return json(400, { error: `This berry already runs ${dev.fw}.` });
      dev.fw_pending = { version: fw.version, url: fw.static ? fw.file : "/api/firmware/file/" + encodeURIComponent(fw.version), sha256: fw.sha256, size: fw.size, requested: now() };
      await set("dev/" + id, dev);
      return json(200, { ok: true, device: publicDev(dev), note: `The berry installs ${fw.version} by itself at its next sync over the hotspot (within 8 minutes).` });
    }
    if (sub === "/firmware-done" && method === "POST") {
      dev.fw = clean(body.version, 20);
      dev.fw_pending = null;
      dev.fw_updated = now();
      await set("dev/" + id, dev);
      await audit(email, "berry firmware updated", id + " \u2192 " + dev.fw);
      return json(200, { ok: true, device: publicDev(dev) });
    }
    if (sub === "/unpair" && method === "POST") {
      dev.owner = null;
      dev.token_hash = null;
      await set("dev/" + id, dev);
      await audit(email, "berry removed", id);
      return json(200, { ok: true });
    }
  }
  if (path === "/alerts" && method === "GET") {
    const a = (await get("alert/" + email) || []).slice(-300).reverse();
    return json(200, { ok: true, alerts: a, unread: a.filter((x) => !x.read).length });
  }
  if (path === "/alerts/read" && method === "POST") {
    const a = await get("alert/" + email) || [];
    for (const x of a) x.read = true;
    await set("alert/" + email, a);
    return json(200, { ok: true });
  }
  if (path === "/trips" && method === "GET") {
    const out = [];
    for (const k of await list("trip/")) {
      const t = await get(k);
      if (t && t.owner === email) out.push(publicTrip(t));
    }
    out.sort((a, b) => b.start - a.start);
    return json(200, { ok: true, trips: out });
  }
  if (path === "/trips" && method === "POST") {
    const mine = new Set((await devicesOf(email)).map((d) => d.id));
    const devices = (Array.isArray(body.devices) ? body.devices : []).map(String).filter((d) => mine.has(d));
    const id = Date.now().toString(36) + rand(3);
    const t = {
      id,
      owner: email,
      name: clean(body.name, 80) || "Trip " + (/* @__PURE__ */ new Date()).toLocaleDateString("en-IN"),
      crop: clean(body.crop, 40) || "Strawberry",
      from: clean(body.from, 80),
      to: clean(body.to, 80),
      vehicle: clean(body.vehicle, 40),
      driver_name: clean(body.driver, 60),
      notes: clean(body.notes, 500),
      labels: Object.fromEntries(Object.entries(body.labels || {}).filter(([k]) => mine.has(k)).map(([k, v]) => [k, clean(v, 30)])),
      devices,
      start: +body.start || now(),
      end: null,
      points: 0
    };
    await set("trip/" + id, t);
    return json(200, { ok: true, trip: publicTrip(t) });
  }
  if (m = path.match(/^\/trips\/([0-9a-z]+)(\/.*)?$/)) {
    const id = m[1], sub = m[2] || "";
    const t = await get("trip/" + id);
    if (!t || t.owner !== email) return json(404, { error: "Trip not found." });
    if (!sub && method === "GET") return json(200, { ok: true, ...await tripReport(t) });
    if (sub === "/gps" && method === "POST") {
      const n = await addGps(t, body.points);
      await set("trip/" + id, t);
      return json(200, { ok: true, points: n });
    }
    if (sub === "/driver" && method === "POST") {
      if (t.end) return json(400, { error: "This trip has ended." });
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "";
      for (let k = 0; k < 5; k++) {
        code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => A[b % A.length]).join("");
        if (!await get("dcode/" + code)) break;
      }
      if (t.driver?.code) await del("dcode/" + t.driver.code);
      const prev = t.driver && typeof t.driver === "object" ? t.driver : {};
      t.driver = { ...prev, code, token_hash: null, created: now(), name: clean(body.name, 60) || prev.name || t.driver_name || "" };
      await set("dcode/" + code, { trip: id, t: now() });
      await set("trip/" + id, t);
      return json(200, {
        ok: true,
        code,
        link: "https://berrytwin.netlify.app/driver/?code=" + code,
        message: `BerryTwin trip "${t.name}": install the BerryTwin Driver app, open it and enter code ${code}. Keep your phone hotspot ON for the whole trip.`
      });
    }
    if (sub === "/messages" && method === "GET") {
      const lang = MSG_LANGS.includes(clean(url.searchParams.get("lang"), 5)) ? clean(url.searchParams.get("lang"), 5) : "en";
      if (t.owner_lang !== lang) {
        t.owner_lang = lang;
        await set("trip/" + id, t);
      }
      const msgs = await listFor(t, "owner", lang, +url.searchParams.get("since") || 0);
      return json(200, {
        ok: true,
        messages: msgs,
        lang,
        driver: t.driver ? { name: t.driver.name || t.driver_name || "", phone: t.driver.phone || "", lang: t.driver.lang || "en", active: !!t.driver.token_hash, joined: t.driver.joined || null } : null
      });
    }
    if (sub === "/messages" && method === "POST") {
      const text = clean(body.text, 500);
      if (!text) return json(400, { error: "Write a message first." });
      if (t.end) return json(400, { error: "This trip has ended." });
      const m2 = await addMessage(t, "owner", text, MSG_LANGS.includes(body.lang) ? body.lang : null, null);
      return json(200, { ok: true, message: msgOut({ ...m2, shown: m2.text, translated: false }), driver_lang: t.driver?.lang || "en" });
    }
    if (sub === "/live" && method === "GET") {
      const gps = await get("gps/" + id) || [];
      const devices = [];
      for (const did of t.devices || []) {
        const d = await get("dev/" + did);
        if (d) devices.push({ ...driverDev(d), label: (t.labels || {})[did] || "", driver_ble: d.driver_ble || null, last: d.last || null });
      }
      return json(200, {
        ok: true,
        trip: publicTrip(t),
        position: gps.length ? gps[gps.length - 1] : null,
        track_tail: gps.slice(-200),
        driver: t.driver ? { name: t.driver.name || "", phone: t.driver.phone || "", lang: t.driver.lang || "en", joined: t.driver.joined || null, last_gps: t.driver.last_gps || null, active: !!t.driver.token_hash } : null,
        unread_messages: await unreadFor(t.id, "owner"),
        devices,
        updated: now(),
        next_update_s: DEFAULT_CONFIG.upload_interval_s
      });
    }
    if (sub === "/end" && method === "POST") {
      t.end = +body.end || now();
      if (t.driver?.code) {
        await del("dcode/" + t.driver.code);
        t.driver.token_hash = null;
      }
      await set("trip/" + id, t);
      return json(200, { ok: true, trip: publicTrip(t) });
    }
    if (sub === "/edit" && method === "POST") {
      for (const f of ["name", "crop", "from", "to", "vehicle", "notes"]) if (body[f] != null) t[f] = clean(body[f], f === "notes" ? 500 : 80);
      if (body.driver != null) t.driver_name = clean(body.driver, 60);
      if (body.labels) t.labels = Object.fromEntries(Object.entries(body.labels).map(([k, v]) => [k, clean(v, 30)]));
      await set("trip/" + id, t);
      return json(200, { ok: true, trip: publicTrip(t) });
    }
    if (sub === "/share" && method === "POST") {
      t.share = body.off ? null : t.share || rand(10);
      await set("trip/" + id, t);
      if (t.share) await set("share/" + t.share, { trip: id });
      return json(200, { ok: true, share: t.share });
    }
    if (sub === "/delete" && method === "POST") {
      await del("trip/" + id);
      await del("gps/" + id);
      return json(200, { ok: true });
    }
    if (sub === "/email" && method === "POST") {
      const rep = await tripReport(t);
      const to = isEmail(clean(body.to, 254).toLowerCase()) ? clean(body.to, 254).toLowerCase() : email;
      const rowsHtml = rep.summary.map((x) => `<tr><td style="padding:6px;border-bottom:1px solid #f3d3d8">${esc(x.name)}${x.label ? " (" + esc(x.label) + ")" : ""}</td>
<td style="padding:6px;border-bottom:1px solid #f3d3d8;font-weight:700">${x.grade} \xB7 ${x.score}</td><td style="padding:6px;border-bottom:1px solid #f3d3d8">${x.bad} hard / ${x.shocks} knocks, peak ${x.peak_g} g</td>
<td style="padding:6px;border-bottom:1px solid #f3d3d8">${x.temp_avg ?? "\u2013"} \xB0C avg, ${x.minutes_warm} min warm</td><td style="padding:6px;border-bottom:1px solid #f3d3d8">${x.squeeze_max}%</td></tr>`).join("");
      await sendMail({
        to,
        replyTo: email,
        subject: `BerryTwin trip report: ${t.name}`,
        html: mailShell(`Trip report: ${t.name}`, `<p>${esc(t.from || "?")} \u2192 ${esc(t.to || "?")} \xB7 ${rep.distance_km} km${rep.link_events.filter((e) => e.kind === "lost").length ? " \xB7 hotspot lost " + rep.link_events.filter((e) => e.kind === "lost").length + "\xD7" : ""} \xB7 ${new Date(t.start).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
<table cellpadding="0" cellspacing="0" style="width:100%;font-size:13px;border-collapse:collapse"><tr style="background:#fff7f8"><th align="left" style="padding:6px">Berry</th><th align="left" style="padding:6px">Grade</th><th align="left" style="padding:6px">Knocks</th><th align="left" style="padding:6px">Temperature</th><th align="left" style="padding:6px">Squeeze</th></tr>${rowsHtml}</table>
<p style="font-size:12px;color:#8a6b70">${esc(rep.method)}</p>
<p>Open the trip in the BerryTwin app to see the bruise map.${t.share ? ` Or view the <a href="https://berrytwin.netlify.app/app/#/shared/${t.share}">shared report</a>.` : ""}</p>`)
      });
      return json(200, { ok: true, sent_to: to });
    }
  }
  if (path === "/tickets" && method === "GET") {
    const out = [];
    for (const k of await list("ticket/")) {
      const x = await get(k);
      if (x && x.email === email) out.push(x);
    }
    out.sort((a, b) => b.t - a.t);
    return json(200, { ok: true, tickets: out });
  }
  return json(404, { error: "Not found", path });
}
async function adminRoute(req, url, path, method, body) {
  const s = await sessionFor(req, "admin");
  if (!s) return json(401, { error: "Admin sign-in needed.", signin: true });
  const role = await isAdmin(s.email);
  if (!role) return json(403, { error: "No longer an administrator." });
  const who = s.email;
  const write = method !== "GET";
  if (write) await audit(who, method + " " + path, JSON.stringify(body).slice(0, 200));
  if (path === "/admin/whoami") return json(200, { ok: true, email: who, role });
  if (path === "/admin/status") {
    const accts = await list("acct/"), devs = await list("dev/"), trips = await list("trip/"), tickets = await list("ticket/");
    let online = 0, paired = 0;
    for (const k of devs) {
      const d = await get(k);
      if (d?.owner) paired++;
      if (d?.last_seen && now() - d.last_seen < 15 * 60 * 1e3) online++;
    }
    let open = 0;
    for (const k of tickets) {
      const t = await get(k);
      if (t?.status === "open") open++;
    }
    const mails = (await list("mail/")).length;
    return json(200, {
      ok: true,
      version: VERSION,
      users: accts.length,
      berries: devs.length,
      paired,
      online,
      trips: trips.length,
      tickets_open: open,
      mails_sent: mails,
      mailer: { configured: !!(env("BREVO_API_KEY") && env("BREVO_SENDER_EMAIL")), sender_set: !!env("BREVO_SENDER_EMAIL"), support_set: !!env("BERRYTWIN_SUPPORT_EMAIL") },
      firmware: await latestFirmware("stable"),
      releases: await releases()
    });
  }
  if (path === "/admin/users" && method === "GET") {
    const out = [];
    for (const k of await list("acct/")) {
      const a = await get(k);
      if (a) out.push({ ...publicAcct(a), last_seen: a.last_seen, revoked: !!a.revoked, last_client: a.last_client });
    }
    const devs = [];
    for (const k of await list("dev/")) {
      const d = await get(k);
      if (d) devs.push(d);
    }
    for (const u of out) u.berries = devs.filter((d) => d.owner === u.email).length;
    out.sort((a, b) => (b.last_seen || 0) - (a.last_seen || 0));
    return json(200, { ok: true, users: out });
  }
  if (path === "/admin/users/revoke" && method === "POST") {
    const e = clean(body.email, 254).toLowerCase();
    const a = await get("acct/" + e);
    if (!a) return json(404, { error: "No such user." });
    a.revoked = !body.restore;
    a.revoked_at = body.restore ? null : now();
    await set("acct/" + e, a);
    if (a.revoked) for (const k of await list("sess/")) {
      const x = await get(k);
      if (x?.email === e) await del(k);
    }
    return json(200, { ok: true, revoked: a.revoked });
  }
  if (path === "/admin/devices" && method === "GET") {
    const out = [];
    for (const k of await list("dev/")) {
      const d = await get(k);
      if (d) out.push({ ...publicDev(d), owner: d.owner, channel: d.channel || "stable" });
    }
    out.sort((a, b) => (b.last_seen || 0) - (a.last_seen || 0));
    return json(200, { ok: true, devices: out });
  }
  if (path === "/admin/devices/release" && method === "POST") {
    const id = clean(body.id, 12);
    const d = await get("dev/" + id);
    if (!d) return json(404, { error: "No such berry." });
    d.owner = null;
    d.token_hash = null;
    await set("dev/" + id, d);
    return json(200, { ok: true });
  }
  if (path === "/admin/kits" && method === "GET") {
    const out = [];
    for (const k of await list("kit/")) {
      const x = await get(k);
      if (x) out.push({ hash: k.slice(4, 16), label: x.label, slots: x.slots, owner: x.owner || null, created: x.created, activated: x.activated || null, revoked: !!x.revoked });
    }
    out.sort((a, b) => b.created - a.created);
    return json(200, { ok: true, kits: out });
  }
  if (path === "/admin/kits" && method === "POST") {
    const n = Math.min(200, Math.max(1, +body.count || 1));
    const slots = Math.min(20, Math.max(1, +body.slots || PAIR_SLOTS_DEFAULT));
    const label = clean(body.label, 40) || "Batch " + (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", codes = [];
    for (let i = 0; i < n; i++) {
      const r = crypto.getRandomValues(new Uint8Array(12));
      const c = Array.from(r, (b) => A[b % A.length]).join("");
      const pretty = "BT-" + c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8, 12);
      const h = await sha256("btkit:" + ("BT" + c));
      await set("kit/" + h, { label: label + " #" + (i + 1), slots, created: now(), by: who });
      codes.push(pretty);
    }
    return json(200, { ok: true, codes, note: "Shown once. Only a hash is stored \u2014 save these now." });
  }
  if (path === "/admin/kits/revoke" && method === "POST") {
    const pre = clean(body.hash, 16);
    for (const k of await list("kit/" + pre)) {
      const x = await get(k);
      x.revoked = !body.restore;
      await set(k, x);
    }
    return json(200, { ok: true });
  }
  if (path === "/admin/firmware" && method === "GET") {
    const fw = [...await get("fw/index") || [], ...await staticFirmware()].sort((a, b) => cmpVer(b.version, a.version));
    return json(200, { ok: true, firmware: fw });
  }
  if (path === "/admin/firmware/upload" && method === "POST") {
    const version = clean(url.searchParams.get("version"), 20);
    const channel = url.searchParams.get("channel") === "beta" ? "beta" : "stable";
    const model = clean(url.searchParams.get("model"), 20) || "bt-c3";
    const notes = clean(url.searchParams.get("notes"), 600);
    if (!/^\d+\.\d+\.\d+$/.test(version)) return json(400, { error: "Version must look like 1.2.3" });
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.length < 5e4 || buf[0] !== 233) return json(400, { error: "This is not an ESP32 app image (.bin should start with 0xE9)." });
    const idx = await get("fw/index") || [];
    if (idx.find((f) => f.version === version && f.model === model)) return json(409, { error: "That version already exists. Never reuse a version number." });
    const sha = await sha256(buf);
    await db().set("fwbin/" + version, buf);
    idx.push({ version, model, channel, size: buf.length, sha256: sha, notes, published: now(), by: who });
    await set("fw/index", idx);
    return json(200, { ok: true, version, sha256: sha, size: buf.length });
  }
  if (path === "/admin/firmware/edit" && method === "POST") {
    const idx = await get("fw/index") || [];
    const f = idx.find((x) => x.version === clean(body.version, 20));
    if (!f) return json(404, { error: "No such version." });
    if (body.channel) f.channel = body.channel === "beta" ? "beta" : "stable";
    if (body.withdrawn != null) f.withdrawn = !!body.withdrawn;
    if (body.notes != null) f.notes = clean(body.notes, 600);
    await set("fw/index", idx);
    return json(200, { ok: true, firmware: f });
  }
  if (path === "/admin/releases" && method === "POST") {
    const cur2 = { ...RELEASE_DEFAULT, ...await get("sys/releases") || {} };
    for (const p of ["desktop", "mac", "android", "ios", "driver_android", "driver_ios", "web"]) {
      if (!body[p]) continue;
      const x = { ...cur2[p] };
      for (const f of ["version", "min", "url", "sha256", "notes"]) if (body[p][f] != null) x[f] = clean(body[p][f], f === "notes" ? 600 : 400);
      cur2[p] = x;
    }
    if (body.notice !== void 0) cur2.notice = body.notice && body.notice.text ? { text: clean(body.notice.text, 300), level: ["info", "warn", "bad"].includes(body.notice.level) ? body.notice.level : "info", t: now() } : null;
    await set("sys/releases", cur2);
    return json(200, { ok: true, releases: cur2 });
  }
  if (path === "/admin/mailcheck" && method === "POST") {
    const out = { configured: !!(env("BREVO_API_KEY") && env("BREVO_SENDER_EMAIL")) };
    if (out.configured) {
      try {
        const r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env("BREVO_API_KEY"), accept: "application/json" } });
        const a = await r.json().catch(() => ({}));
        out.account = r.ok ? { ok: true, plan: (a.plan || []).map((p) => p.type + (p.credits != null ? " (" + p.credits + " credits)" : "")).join(", ") } : { ok: false, error: a.message || "HTTP " + r.status };
        const r2 = await fetch("https://api.brevo.com/v3/senders", { headers: { "api-key": env("BREVO_API_KEY"), accept: "application/json" } });
        const sd = await r2.json().catch(() => ({}));
        const from = env("BREVO_SENDER_EMAIL").toLowerCase();
        const match = (sd.senders || []).find((x) => (x.email || "").toLowerCase() === from);
        out.sender = r2.ok ? { found: !!match, active: match ? !!match.active : false } : { error: sd.message || "HTTP " + r2.status };
      } catch (e) {
        out.account = { ok: false, error: e.message };
      }
      if (body.send) {
        try {
          await sendMail({ to: who, subject: "BerryTwin mail test", html: mailShell("Mail test", "<p>If you can read this, BerryTwin email works.</p>") });
          out.test = { ok: true, to: who };
        } catch (e) {
          out.test = { ok: false, error: e.message };
        }
      }
    }
    return json(200, { ok: true, ...out });
  }
  if (path === "/admin/broadcast" && method === "POST") {
    const subject = clean(body.subject, 150), text = clean(body.text, 5e3);
    if (!subject || text.length < 5) return json(400, { error: "Add a subject and a message." });
    const to = [];
    for (const k of await list("acct/")) {
      const a = await get(k);
      if (a && !a.revoked) to.push(a.email);
    }
    if (body.test) to.splice(0, to.length, who);
    let sent = 0, failed = [];
    for (const e of to) {
      try {
        await sendMail({
          to: e,
          subject,
          replyTo: env("BERRYTWIN_SUPPORT_EMAIL") || void 0,
          html: mailShell(subject, `<div style="white-space:pre-wrap">${esc(text)}</div>`)
        });
        sent++;
      } catch (err) {
        failed.push(e + ": " + err.message);
        if (failed.length > 3) break;
      }
    }
    return json(200, { ok: true, sent, failed, total: to.length });
  }
  if (path === "/admin/products" && method === "GET") return json(200, { ok: true, products: await products() });
  if (path === "/admin/products" && method === "POST") {
    const list2 = (Array.isArray(body.products) ? body.products : []).slice(0, 30).map((p, i) => ({
      id: clean(p.id, 24).toLowerCase().replace(/[^a-z0-9-]/g, "") || "kit" + (i + 1),
      name: clean(p.name, 60) || "Kit",
      berries: Math.min(100, Math.max(1, parseInt(p.berries) || 1)),
      price: Math.max(0, Math.round(+p.price || 0)),
      mrp: Math.max(0, Math.round(+p.mrp || 0)),
      active: p.active !== false,
      badge: clean(p.badge, 24),
      blurb: clean(p.blurb, 240),
      features: (Array.isArray(p.features) ? p.features : String(p.features || "").split("\n")).map((f) => clean(f, 100)).filter(Boolean).slice(0, 8)
    }));
    if (!list2.length) return json(400, { error: "Keep at least one product." });
    if (new Set(list2.map((p) => p.id)).size !== list2.length) return json(400, { error: "Two products have the same ID." });
    await set("sys/products", list2);
    await audit(who, "shop.products", list2.map((p) => `${p.id} ${inr(p.price)}`).join(", "));
    return json(200, { ok: true, products: list2 });
  }
  if (path === "/admin/orders" && method === "GET") {
    const out = [];
    for (const k of await list("order/")) {
      const x = await get(k);
      if (x) out.push(x);
    }
    out.sort((a, b) => b.t - a.t);
    return json(200, { ok: true, orders: out });
  }
  if (path === "/admin/orders/update" && method === "POST") {
    const o = await get("order/" + clean(body.id, 16));
    if (!o) return json(404, { error: "No such order." });
    const status = ORDER_STATUS.includes(body.status) ? body.status : o.status;
    const note = clean(body.note, 1e3), publicNote = clean(body.public_note, 600);
    o.status = status;
    o.history = [...o.history || [], { t: now(), status, by: who, note, public_note: publicNote }];
    if (body.admin_note != null) o.admin_note = clean(body.admin_note, 2e3);
    let kit = null;
    if ((status === "paid" || status === "shipped") && !o.kit_sent) {
      const slots = o.items.reduce((t, i) => t + i.berries * i.qty, 0);
      kit = await newKit(`Order ${o.id}: ${o.name}`, slots, who);
      o.kit_sent = now();
      o.kit_hint = kit.slice(0, 7) + "-\u2026";
    }
    await set("order/" + o.id, o);
    await audit(who, "shop.order." + status, o.id);
    let mailed = false;
    const steps = { confirmed: "Your order is confirmed", paid: "Payment received \u2014 here is your kit code", shipped: "Your kit is on its way", delivered: "Delivered \u2014 happy tracking!", cancelled: "Your order was cancelled" };
    if (body.notify !== false && steps[status]) {
      try {
        await sendMail({
          to: o.email,
          subject: `BerryTwin order ${o.id}: ${steps[status]}`,
          html: mailShell(steps[status], `<p>Hi ${esc(o.name.split(" ")[0])},</p>${publicNote ? `<p style="white-space:pre-wrap">${esc(publicNote)}</p>` : ""}${orderTable(o)}
${kit ? `<p>Your kit code gives you <b>${o.items.reduce((t, i) => t + i.berries * i.qty, 0)} berry slots</b> and access to all the BerryTwin apps:</p><p style="font:600 20px ui-monospace,Menlo,Consolas,monospace;letter-spacing:3px;color:${MAIL_BRAND.accent}">${kit}</p><ol><li>Download the app: <a href="https://berrytwin.netlify.app/download/">berrytwin.netlify.app/download</a></li><li>Sign in with this email.</li><li>Account \u2192 Kit \u2192 enter the code \u2192 Activate.</li><li>Pair each berry and start your first trip.</li></ol>` : ""}
<p>Order status: <a href="https://berrytwin.netlify.app/pages/shop/?order=${o.id}">berrytwin.netlify.app/pages/shop</a></p>`)
        });
        mailed = true;
      } catch {
      }
    }
    return json(200, { ok: true, order: o, kit_code: kit, mailed });
  }
  if (path === "/admin/tickets" && method === "GET") {
    const out = [];
    for (const k of await list("ticket/")) {
      const x = await get(k);
      if (x) out.push(x);
    }
    out.sort((a, b) => b.t - a.t);
    return json(200, { ok: true, tickets: out });
  }
  if (path === "/admin/tickets/reply" && method === "POST") {
    const t = await get("ticket/" + clean(body.id, 20));
    if (!t) return json(404, { error: "No such ticket." });
    const text = clean(body.text, 5e3);
    if (text) {
      await sendMail({
        to: t.email,
        replyTo: env("BERRYTWIN_SUPPORT_EMAIL") || void 0,
        subject: `Re: [BerryTwin ${t.id}] ${t.topic}`,
        html: mailShell("Reply from BerryTwin support", `<div style="white-space:pre-wrap">${esc(text)}</div><hr style="border:0;border-top:1px solid #f3d3d8"><p style="color:#8a6b70;font-size:12px">Your message:</p><div style="white-space:pre-wrap;color:#8a6b70;font-size:12px">${esc(t.message)}</div>`)
      });
      t.replies.push({ t: now(), by: who, text });
    }
    if (body.status) t.status = body.status === "closed" ? "closed" : "open";
    await set("ticket/" + t.id, t);
    return json(200, { ok: true, ticket: t });
  }
  if (path === "/admin/audit" && method === "GET") {
    const keys = (await list("audit/")).sort().slice(-300).reverse();
    const out = [];
    for (const k of keys) {
      const x = await get(k);
      if (x) out.push(x);
    }
    return json(200, { ok: true, audit: out });
  }
  if (path === "/admin/admins") {
    if (method === "GET") return json(200, { ok: true, owner_is_you: role === "owner", admins: await get("sys/admins") || [] });
    if (role !== "owner") return json(403, { error: "Only the owner can change administrators." });
    const e = clean(body.email, 254).toLowerCase();
    if (!isEmail(e)) return json(400, { error: "Invalid email." });
    let a = await get("sys/admins") || [];
    a = a.filter((x) => x.email !== e);
    if (!body.remove) a.push({ email: e, role: "admin", added: now(), by: who });
    await set("sys/admins", a);
    return json(200, { ok: true, admins: a });
  }
  if (path === "/admin/invites" && method === "GET") {
    const out = [];
    for (const k of await list("invite/")) {
      const x = await get(k);
      if (x) out.push(x);
    }
    out.sort((a, b) => b.t - a.t);
    return json(200, { ok: true, invites: out, owner: role === "owner" });
  }
  if (path === "/admin/invites" && method === "POST") {
    const email = clean(body.email, 254).toLowerCase(), name = clean(body.name, 80);
    const kind = body.kind === "admin" ? "admin" : body.kind === "both" ? "both" : "app";
    const note = clean(body.message, 1500);
    if (!isEmail(email)) return json(400, { error: "Enter a valid email address." });
    if (kind !== "app" && role !== "owner") return json(403, { error: "Only the owner can invite administrators." });
    let kitCode = null;
    if (kind !== "admin" && body.kit) {
      const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const c = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => A[b % A.length]).join("");
      kitCode = "BT-" + c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8, 12);
      await set("kit/" + await sha256("btkit:BT" + c), { label: "Invite: " + email, slots: Math.min(20, Math.max(1, +body.slots || PAIR_SLOTS_DEFAULT)), created: now(), by: who });
    }
    if (kind !== "app") {
      let a = await get("sys/admins") || [];
      if (!a.find((x) => x.email === email)) a.push({ email, role: "admin", added: now(), by: who, invited: true });
      await set("sys/admins", a);
    }
    const first = name ? esc(name.split(" ")[0]) : "there";
    const appPart = kind !== "admin" ? `<p><b>Get the BerryTwin app</b> for Windows, Mac, Android or iPhone, then sign in with this email address (${esc(email)}) \u2014 we'll email you a 6-digit code each time.</p>
<p>${mailButton("https://berrytwin.netlify.app/download/", "Download BerryTwin", "primary")}</p>
${kitCode ? `<p>Your kit activation code (Account \u2192 Activate kit):</p><p style="font:600 20px ui-monospace,Menlo,Consolas,monospace;letter-spacing:3px;color:${MAIL_BRAND.accent}">${kitCode}</p>` : ""}
<p>New to BerryTwin? <a href="https://berrytwin.netlify.app/app/">Try the live simulation</a> or watch the <a href="https://berrytwin.netlify.app/media/berry-setup.mp4">setup video</a>.</p>` : "";
    const adminPart = kind !== "app" ? `<p><b>You've been made a BerryTwin administrator.</b> Open the admin portal and sign in with this email address (${esc(email)}):</p>
<p>${mailButton("https://berrytwin.netlify.app/admin/", "Open the admin portal", "secondary")}</p>` : "";
    try {
      await sendMail({
        to: email,
        replyTo: who,
        subject: kind === "app" ? "You're invited to BerryTwin" : kind === "admin" ? "You're invited to the BerryTwin admin portal" : "You're invited to BerryTwin and its admin portal",
        html: mailShell("You're invited to BerryTwin", `<p>Hi ${first},</p><p>${esc(who)} invited you to BerryTwin \u2014 fruit-shaped loggers that show where produce gets knocked, squeezed or warmed on the way to market.</p>
${note ? `${mailQuote(esc(note))}` : ""}${appPart}${adminPart}`)
      });
    } catch (e) {
      return json(502, { error: "Could not send the invite: " + e.message });
    }
    const id = Date.now().toString(36) + rand(3);
    const rec = { id, email, name, kind, kit: kitCode ? kitCode.slice(0, 7) + "-\u2026" : null, t: now(), by: who, sends: 1 };
    await set("invite/" + id, rec);
    return json(200, { ok: true, invite: rec, kit_code: kitCode });
  }
  if (path === "/admin/invites/resend" && method === "POST") {
    const x = await get("invite/" + clean(body.id, 20));
    if (!x) return json(404, { error: "No such invite." });
    try {
      await sendMail({
        to: x.email,
        replyTo: who,
        subject: "Reminder: you're invited to BerryTwin",
        html: mailShell("A reminder from BerryTwin", `<p>Hi ${esc(x.name ? x.name.split(" ")[0] : "there")},</p><p>Just a reminder that ${esc(x.by)} invited you to BerryTwin.</p>
${x.kind !== "admin" ? `<p><a href="https://berrytwin.netlify.app/download/">Download the BerryTwin app</a> and sign in with ${esc(x.email)}.</p>` : ""}
${x.kind !== "app" ? `<p><a href="https://berrytwin.netlify.app/admin/">Open the admin portal</a> and sign in with ${esc(x.email)}.</p>` : ""}`)
      });
    } catch (e) {
      return json(502, { error: "Could not send: " + e.message });
    }
    x.sends = (x.sends || 1) + 1;
    x.last = now();
    await set("invite/" + x.id, x);
    return json(200, { ok: true, invite: x });
  }
  if (path === "/admin/invites/delete" && method === "POST") {
    await del("invite/" + clean(body.id, 20));
    return json(200, { ok: true });
  }
  if (path === "/admin/signout" && method === "POST") {
    await del("sess/" + s.tokHash);
    return json(200, { ok: true });
  }
  return json(404, { error: "Not found", path });
}
var LOADER_COMPAT = 1;

// netlify/functions-src/api.mjs
globalThis.__btBlobs = main_exports;
var env2 = (k) => globalThis.Netlify?.env?.get?.(k) ?? process.env[k];
var BASE = env2("BT_CODE_URL") || "https://rkthegoat837.github.io/berrytwin/server/";
var CHECK_MS = 6e4;
var cur = { id: "built-in", mod: core_exports };
var checked = 0;
var loading = null;
var sha2562 = async (t) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))).toString("hex");
async function compile(code, id) {
  const mod = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
  if (typeof mod.default !== "function" || mod.LOADER_COMPAT !== 1) throw new Error("not a compatible server bundle");
  return { id, mod };
}
async function getText(url, ms) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: "no-store" });
    if (!r.ok) throw new Error(url + " " + r.status);
    return await r.text();
  } finally {
    clearTimeout(tm);
  }
}
async function refresh() {
  if (env2("BT_REMOTE_CODE") === "off") return;
  const store = getStore({ name: "berrytwin", consistency: "strong" });
  try {
    const man = JSON.parse(await getText(BASE + "manifest.json?t=" + Date.now(), 2500));
    if (!man.sha256 || man.sha256 === cur.id) return;
    const code = await getText(BASE + man.file, 6e3);
    if (await sha2562(code) !== man.sha256) throw new Error("server bundle checksum mismatch");
    cur = await compile(code, man.sha256);
    globalThis.__btCode = (man.commit || man.sha256.slice(0, 7)) + " from GitHub";
    try {
      const saved = await store.get("sys/code", { type: "json" });
      if (saved?.sha256 !== man.sha256) await store.setJSON("sys/code", { sha256: man.sha256, commit: man.commit, code, at: Date.now() });
    } catch {
    }
  } catch (e) {
    console.log("code refresh:", e.message);
    if (cur.mod === core_exports) {
      try {
        const saved = await store.get("sys/code", { type: "json" });
        if (saved?.code && await sha2562(saved.code) === saved.sha256) {
          cur = await compile(saved.code, saved.sha256);
          globalThis.__btCode = (saved.commit || saved.sha256.slice(0, 7)) + " (saved copy)";
        }
      } catch (e2) {
        console.log("saved code:", e2.message);
      }
    }
  }
}
var api_default = async (req, context) => {
  if (Date.now() - checked > CHECK_MS) {
    checked = Date.now();
    loading = refresh().finally(() => {
      loading = null;
    });
  }
  if (loading && cur.mod === core_exports) await loading;
  return cur.mod.default(req, context);
};
var config = { path: "/api/*" };
export {
  config,
  api_default as default
};
