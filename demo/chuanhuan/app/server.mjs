import{createRequire as __cr}from'module';const require=__cr(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/ws/lib/constants.js"(exports, module) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: /* @__PURE__ */ Symbol("kIsForOnEventAttribute"),
      kListener: /* @__PURE__ */ Symbol("kListener"),
      kStatusCode: /* @__PURE__ */ Symbol("status-code"),
      kWebSocket: /* @__PURE__ */ Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/ws/lib/buffer-util.js"(exports, module) {
    "use strict";
    var { websocketMask, websocketUnmask } = __require("http");
    var {
      types: { isAnyArrayBuffer }
    } = __require("util");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function concatSlow(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) {
        const buf = list[0];
        if (buf.length === buf.buffer.byteLength) return buf;
        const target2 = Buffer.allocUnsafeSlow(buf.length);
        target2.set(buf);
        return target2;
      }
      const target = Buffer.allocUnsafeSlow(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (isAnyArrayBuffer(data)) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module.exports = {
      concat,
      concatSlow,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = __require("bufferutil");
        module.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/ws/lib/limiter.js"(exports, module) {
    "use strict";
    var kDone = /* @__PURE__ */ Symbol("kDone");
    var kRun = /* @__PURE__ */ Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module.exports = Limiter;
  }
});

// node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/ws/lib/permessage-deflate.js"(exports, module) {
    "use strict";
    var zlib = __require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode, NOOP } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = /* @__PURE__ */ Symbol("permessage-deflate");
    var kTotalLength = /* @__PURE__ */ Symbol("total-length");
    var kCallback = /* @__PURE__ */ Symbol("callback");
    var kBuffers = /* @__PURE__ */ Symbol("buffers");
    var windowBitsRegex = /^(?:[89]|1[0-5])$/;
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        if (response.length > 1) {
          throw new Error("Multiple extension negotiation responses");
        }
        const params = response[0];
        if (!params.client_no_context_takeover) {
          if (this._options.clientNoContextTakeover) {
            params.client_no_context_takeover = true;
          }
        } else if (this._options.clientNoContextTakeover === false) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (this._options.serverNoContextTakeover && !params.server_no_context_takeover) {
          throw new Error('Missing parameter "server_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        if (typeof this._options.serverMaxWindowBits === "number" && (!params.server_max_window_bits || params.server_max_window_bits > this._options.serverMaxWindowBits)) {
          throw new Error('Missing or invalid parameter "server_max_window_bits"');
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                if (!windowBitsRegex.test(value)) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = +value;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              if (!windowBitsRegex.test(value)) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = +value;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          if (!this._inflate) {
            return;
          }
          const concat = fin ? bufferUtil.concat : bufferUtil.concatSlow;
          const data2 = concat(this._inflate[kBuffers], this._inflate[kTotalLength]);
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module.exports = PerMessageDeflate2;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this.removeListener("data", inflateOnData);
      this.removeListener("error", inflateOnError);
      this.on("error", NOOP);
      this.close();
      this[kPerMessageDeflate]._inflate = null;
      const err = new RangeError("Max payload size exceeded");
      err.code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      err[kStatusCode] = 1009;
      this[kCallback](err);
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/ws/lib/validation.js"(exports, module) {
    "use strict";
    var { isUtf8 } = __require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = __require("utf-8-validate");
        module.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/ws/lib/receiver.js"(exports, module) {
    "use strict";
    var { Writable } = __require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._headIndex = 0;
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._errored || this._opcode === 8 && this._state === GET_INFO) {
          cb();
          return;
        }
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        const head = this._buffers[this._headIndex];
        if (n === head.length) {
          this._headIndex++;
          if (!this._fin && !this._compressed && this._state === GET_DATA && head.length !== head.buffer.byteLength) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(head);
            return dst2;
          }
          return head;
        }
        if (n < head.length) {
          this._buffers[this._headIndex] = new FastBuffer(
            head.buffer,
            head.byteOffset + n,
            head.length - n
          );
          if (!this._fin && !this._compressed && this._state === GET_DATA) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(new Uint8Array(head.buffer, head.byteOffset, n));
            return dst2;
          }
          return new FastBuffer(head.buffer, head.byteOffset, n);
        }
        let dst;
        if (!this._fin && !this._compressed && this._state === GET_DATA) {
          dst = Buffer.allocUnsafeSlow(n);
        } else {
          dst = Buffer.allocUnsafe(n);
        }
        do {
          const buf = this._buffers[this._headIndex];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(buf, offset);
            this._headIndex++;
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[this._headIndex] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Flushes already consumed buffers.
       *
       * @private
       */
      flushConsumedBuffers() {
        if (this._headIndex === 0) return;
        this._buffers.splice(0, this._headIndex);
        this._headIndex = 0;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this.flushConsumedBuffers();
              this._loop = false;
              return;
          }
        } while (this._loop);
        this.flushConsumedBuffers();
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        let buf = this._buffers[this._headIndex];
        if (buf.length > 2) {
          this._bufferedBytes -= 2;
          this._buffers[this._headIndex] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + 2,
            buf.length - 2
          );
        } else {
          buf = this.consume(2);
        }
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module.exports = Receiver2;
  }
});

// node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/ws/lib/sender.js"(exports, module) {
    "use strict";
    var { Duplex } = __require("stream");
    var { randomFillSync } = __require("crypto");
    var {
      types: { isUint8Array }
    } = __require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = /* @__PURE__ */ Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly2;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly2 = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly2 = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly2 = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly: readOnly2,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly2;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly2 = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly2 = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly2 = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly: readOnly2,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly2;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly2 = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly2 = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly2 = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly: readOnly2,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/ws/lib/event-target.js"(exports, module) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = /* @__PURE__ */ Symbol("kCode");
    var kData = /* @__PURE__ */ Symbol("kData");
    var kError = /* @__PURE__ */ Symbol("kError");
    var kMessage = /* @__PURE__ */ Symbol("kMessage");
    var kReason = /* @__PURE__ */ Symbol("kReason");
    var kTarget = /* @__PURE__ */ Symbol("kTarget");
    var kType = /* @__PURE__ */ Symbol("kType");
    var kWasClean = /* @__PURE__ */ Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/ws/lib/extension.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token2 = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token2, params);
      } else {
        if (paramName === void 0) {
          push(params, token2, true);
        } else if (mustUnescape) {
          push(params, paramName, token2.replace(/\\/g, ""));
        } else {
          push(params, paramName, token2);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension2].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module.exports = { format, parse };
  }
});

// node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/ws/lib/websocket.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var https2 = __require("https");
    var http3 = __require("http");
    var net = __require("net");
    var querystring = __require("querystring");
    var tls = __require("tls");
    var { randomBytes: randomBytes4, createHash } = __require("crypto");
    var { Duplex, Readable } = __require("stream");
    var { URL: URL2 } = __require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = /* @__PURE__ */ Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL2(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes4(16).toString("base64");
      const request = isSecure ? https2.request : http3.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        try {
          req = websocket._req = request(opts);
        } catch (err) {
          if (websocket._redirects === 0) throw err;
          emitErrorAndClose(websocket, err);
          return;
        }
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("information", (info) => {
        if (req[kAborted]) return;
        abortHandshake(
          websocket,
          req,
          `Unexpected server response: ${info.statusCode}`
        );
      });
      req.on("response", (res) => {
        if (req[kAborted]) return;
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        if (req[kAborted]) return;
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket2.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/ws/lib/stream.js"(exports, module) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = __require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open2() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open2() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module.exports = createWebSocketStream2;
  }
});

// node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/ws/lib/subprotocol.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module.exports = { parse };
  }
});

// node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/ws/lib/websocket-server.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var http3 = __require("http");
    var { Duplex } = __require("stream");
    var { createHash } = __require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http3.createServer((req, res) => {
            const body = http3.STATUS_CODES[426];
            res.writeHead(426, {
              Connection: "Upgrade",
              "Content-Length": body.length,
              "Content-Type": "text/plain",
              Upgrade: "websocket"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message, {
            Allow: "GET"
          });
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== "13" && version !== "8") {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === "8" ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http3.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http3.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// src/server.mjs
import http2 from "node:http";
import fs2 from "node:fs";
import os from "node:os";
import path2 from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes as randomBytes3 } from "node:crypto";
import { execFile } from "node:child_process";

// node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// src/sim.js
var DT = 1 / 60;
var countDown = (seconds2, dt = DT) => dt === DT ? Math.max(0, Math.round(seconds2 / DT) - 1) * DT : Math.max(0, seconds2 - dt);
var G = 9.81;
var BASE_DRAG = 0.85;
var BALL_R = 0.1;
var ARENA = Object.freeze({ hx: 2, h: 3, hz: 4 });
var RING = Object.freeze({ y: 2, z: ARENA.hz - 1.5, tube: 0.05 });
var SMALL_ARENA = Object.freeze({ hx: 1.5, h: 2.5, hz: 3 });
var SMALL_RING = Object.freeze({ y: 1.5, z: 1.8, tube: RING.tube });
var RING_INNER = Object.freeze({ easy: 0.4, std: 0.15 });
var GOAL_SIGNAL_SECONDS = 0.75;
var HOVER_THROTTLE = 0.55;
var throttle = (t) => Math.max(0, Math.min(1, (t + 1) / 2));
var PEN_LIMIT = 5;
var SHOOTOUT_LIMIT = 16;
var GOLDEN_SECONDS = 60;
var ROOM_MODES = ["attack", "standard"];
var isTimedMatch = (opt) => opt.timed === true && opt.sets === 1 && ROOM_MODES.includes(opt.mode);
var parked = (pen, id) => !!pen && id !== pen.sid && id !== pen.did;
var GEARS = [
  { name: "慢速", tilt: 0.19, climb: 1.3, yaw: 1.6 },
  { name: "標準", tilt: 0.3, climb: 1.95, yaw: 2.3 },
  { name: "高速", tilt: 0.44, climb: 2.6, yaw: 2.9 }
];
var DEFAULTS = { mode: "attack", minutes: 3, sets: 1, goal: "easy", ai: 1 };
var clamp = (v, a, b) => v < a ? a : v > b ? b : v;
var wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
var attackDir = (team) => team === 0 ? -1 : 1;
var hasGoal = (cfg, team) => cfg.goals?.[team] !== false;
var emptyInput = () => ({ t: 0, y: 0, p: 0, r: 0, b: 0, g: 1 });
function cleanInput(i) {
  const n = (v) => Number.isFinite(v) ? clamp(v, -1, 1) : 0;
  return { t: n(i?.t), y: n(i?.y), p: n(i?.p), r: n(i?.r), b: i?.b === true || i?.b === 1 ? 1 : 0, g: [0, 1, 2].includes(i?.g) ? i.g : 1 };
}
function makeDrone(id, team, role) {
  return {
    id,
    team,
    role,
    x: 0,
    y: BALL_R,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    yr: 0,
    pit: 0,
    rol: 0,
    // 機頭方向、轉速、前傾、右傾
    boost: 1,
    bt: 0,
    stun: 0,
    wash: 0,
    // 衝刺電量、衝刺剩餘秒、失控剩餘秒、下洗強度
    armed: true,
    ringT: 0,
    bench: false
  };
}
function stepDrone(d, inp, cfg, dt, ev) {
  if (d.bench || d.off) return;
  const gear = GEARS[inp.g] || GEARS[1];
  const ctl = d.stun > 0 ? 0.12 : 1;
  if (d.stun > 0) d.stun = countDown(d.stun, dt);
  if (cfg.boost) {
    if (d.bt > 0) d.bt = countDown(d.bt, dt);
    else d.boost = Math.min(1, d.boost + dt / 4);
    if (inp.b && !d.pb && d.bt <= 0 && d.boost >= 0.999 && d.stun <= 0) {
      d.bt = 0.55;
      d.boost = 0;
      if (ev) ev.push({ k: "boost", id: d.id });
    }
    d.pb = inp.b;
  }
  const boosting = d.bt > 0;
  const tilt = gear.tilt * (boosting ? 1.25 : 1);
  const k = 1 - Math.exp(-dt / 0.11);
  d.pit += (inp.p * tilt * ctl - d.pit) * k;
  d.rol += (inp.r * tilt * ctl - d.rol) * k;
  d.yr += (inp.y * gear.yaw * ctl - d.yr) * (1 - Math.exp(-dt / 0.09));
  d.yaw = wrap(d.yaw - d.yr * dt);
  const s = Math.sin(d.yaw), c = Math.cos(d.yaw);
  const fx = -s, fz = -c, rx = c, rz = -s;
  const manualLift = G * throttle(inp.t) / HOVER_THROTTLE * Math.cos(d.pit) * Math.cos(d.rol);
  const lift = cfg.manual ? manualLift : G;
  const af = lift * Math.tan(d.pit), ar = lift * Math.tan(d.rol);
  let ax = fx * af + rx * ar, az = fz * af + rz * ar;
  if (boosting) {
    ax += fx * 13;
    az += fz * 13;
  }
  const sp = Math.hypot(d.vx, d.vz);
  const drag = BASE_DRAG + 0.09 * sp;
  d.vx += (ax - d.vx * drag) * dt;
  d.vz += (az - d.vz * drag) * dt;
  if (d.stun > 0) d.vy -= 5.5 * dt;
  else if (cfg.manual) d.vy += (lift - G - d.vy * (0.68 + 0.15 * Math.abs(d.vy))) * dt;
  else {
    const want = inp.t * gear.climb;
    d.vy += clamp((want - d.vy) * 7, -11, 11) * dt;
  }
  if (d.wash > 0) d.vy -= d.wash * 7.5 * dt;
  d.x0 = d.x;
  d.y0 = d.y;
  d.z0 = d.z;
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  d.z += d.vz * dt;
  collideArena(d, cfg, ev, dt);
}
function bounce(d, nx, ny, nz, e, kind, ev) {
  const vn = d.vx * nx + d.vy * ny + d.vz * nz;
  if (vn >= 0) return;
  d.vx -= (1 + e) * vn * nx;
  d.vy -= (1 + e) * vn * ny;
  d.vz -= (1 + e) * vn * nz;
  const f = 0.97;
  d.vx *= f;
  d.vz *= f;
  if (-vn > 0.55 && ev) ev.push({ k: kind, id: d.id, v: +(-vn).toFixed(2), nx: +nx.toFixed(2), ny: +ny.toFixed(2), nz: +nz.toFixed(2) });
}
function collideRing(d, x, y, z, inner, tube, s, c, ev, dt) {
  const limit = BALL_R + tube, major = inner + tube;
  const ax = d.x - x, ay = d.y - y, az = d.z - z;
  const depth = ax * s + az * c;
  const before = dt ? (d.x0 - x) * s + (d.z0 - z) * c : depth;
  const crossing = before * depth < 0;
  if (!crossing && Math.abs(depth) > limit) return;
  const lateral = ax * c - az * s;
  if (crossing) {
    const lx = (d.x0 - x) * c - (d.z0 - z) * s, ly = d.y0 - y;
    const t = before / (before - depth);
    const gap = (u) => Math.hypot(
      Math.hypot(lx + (lateral - lx) * u, ly + (ay - ly) * u) - major,
      before + (depth - before) * u
    ) - limit;
    if (gap(t) < -1e-9 && gap(0) >= -1e-9) {
      let a = 0, b = t;
      for (let i = 0; i < 14; i++) {
        const mid = (a + b) / 2;
        if (gap(mid) > 0) a = mid;
        else b = mid;
      }
      const l = lx + (lateral - lx) * b, h = ly + (ay - ly) * b, n = before + (depth - before) * b;
      const r = Math.hypot(l, h), f2 = (r - major) / (r * Math.hypot(r - major, n));
      const side = l * f2, face2 = n / Math.hypot(r - major, n);
      bounce(d, side * c + face2 * s, h * f2, -side * s + face2 * c, 0.35, "ring", ev);
      const rest = (1 - b) * dt;
      d.x = d.x0 + (d.x - d.x0) * b + d.vx * rest;
      d.y = d.y0 + (d.y - d.y0) * b + d.vy * rest;
      d.z = d.z0 + (d.z - d.z0) * b + d.vz * rest;
      return;
    }
  }
  const radius = Math.hypot(lateral, ay);
  if (radius < 1e-6) return;
  const dr = radius - major, dist = Math.hypot(dr, depth);
  if (dist >= limit) return;
  const f = dist > 1e-9 ? dr / (dist * radius) : 0;
  const face = dist > 1e-9 ? depth / dist : d.vx * s + d.vz * c > 0 ? -1 : 1;
  const nx = lateral * f * c + face * s, ny = ay * f, nz = -lateral * f * s + face * c;
  const push = limit - dist;
  d.x += nx * push;
  d.y += ny * push;
  d.z += nz * push;
  bounce(d, nx, ny, nz, 0.35, "ring", ev);
}
function collideArena(d, cfg, ev, dt = 0) {
  const R = BALL_R, A = cfg.A || ARENA;
  if (d.x > A.hx - R) {
    d.x = A.hx - R;
    bounce(d, -1, 0, 0, 0.45, "wall", ev);
  }
  if (d.x < -A.hx + R) {
    d.x = -A.hx + R;
    bounce(d, 1, 0, 0, 0.45, "wall", ev);
  }
  if (d.z > A.hz - R) {
    d.z = A.hz - R;
    bounce(d, 0, 0, -1, 0.45, "wall", ev);
  }
  if (d.z < -A.hz + R) {
    d.z = -A.hz + R;
    bounce(d, 0, 0, 1, 0.45, "wall", ev);
  }
  if (d.y < R) {
    d.y = R;
    bounce(d, 0, 1, 0, 0.35, "floor", ev);
  }
  if (d.y > A.h - R) {
    d.y = A.h - R;
    bounce(d, 0, -1, 0, 0.3, "wall", ev);
  }
  if (cfg.rings) {
    for (const g of cfg.rings) if (g.up >= 0.98) {
      collideRing(d, g.x, g.y, g.z, g.inner, RING.tube, Math.sin(g.yaw), Math.cos(g.yaw), ev, dt);
    }
  } else {
    const ring = cfg.ring || RING;
    for (const team of [0, 1]) if (hasGoal(cfg, team)) {
      collideRing(d, 0, ring.y, -attackDir(team) * ring.z, cfg.inner, ring.tube, 0, 1, ev, dt);
    }
  }
}
function simConfig(opt) {
  const inner = RING_INNER[opt.goal] || RING_INNER.easy;
  const small = opt.court === "small";
  const manual = opt.mode === "free" && opt.throttle === "manual";
  return {
    A: small ? SMALL_ARENA : ARENA,
    ring: small ? SMALL_RING : RING,
    small,
    inner,
    manual,
    ...manual ? { openField: true, goals: [false, false] } : {},
    boost: opt.mode !== "standard" && opt.mode !== "free"
  };
}
function separateDrones(a, b, swept) {
  const diameter = 2 * BALL_R, limit = diameter * diameter;
  let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const dist2 = dx * dx + dy * dy + dz * dz;
  if (swept) {
    const x = b.x0 - a.x0, y = b.y0 - a.y0, z = b.z0 - a.z0;
    const ux = dx - x, uy = dy - y, uz = dz - z;
    const speed2 = ux * ux + uy * uy + uz * uz;
    if (dist2 > limit + speed2) return null;
    const approach = -(x * ux + y * uy + z * uz);
    const above = x * x + y * y + z * z - limit;
    const disc = approach * approach - speed2 * above;
    if (above >= -1e-10 && approach > 0 && disc > 0 && speed2 > 1e-12) {
      const time = Math.max(0, (approach - Math.sqrt(disc)) / speed2);
      if (time < 1) {
        dx = x + time * ux;
        dy = y + time * uy;
        dz = z + time * uz;
        const after = (1 - time) / 2;
        a.x += ux * after;
        a.y += uy * after;
        a.z += uz * after;
        b.x -= ux * after;
        b.y -= uy * after;
        b.z -= uz * after;
        return { nx: dx / diameter, ny: dy / diameter, nz: dz / diameter };
      }
    }
  }
  if (dist2 >= limit) return null;
  let dist = Math.sqrt(dist2);
  if (dist < 1e-9) {
    dx = a.vx - b.vx;
    dy = a.vy - b.vy;
    dz = a.vz - b.vz;
    const relative = Math.hypot(dx, dy, dz);
    if (relative > 0) {
      dx /= relative;
      dy /= relative;
      dz /= relative;
    } else dx = 1;
    dist = 0;
  }
  const nx = dx / (dist || 1), ny = dy / (dist || 1), nz = dz / (dist || 1);
  const push = (diameter - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  a.z -= nz * push;
  b.x += nx * push;
  b.y += ny * push;
  b.z += nz * push;
  return { nx, ny, nz };
}
function settleContacts(drones, touched, cfg, events) {
  if (!touched) return;
  for (const d of drones) if (touched & 1 << d.id) collideArena(d, cfg, events);
  const limit = (2 * BALL_R - 1e-5) ** 2;
  for (let pass = 0; pass < 64; pass++) {
    let moved = 0;
    for (let i = 0; i < drones.length; i++) {
      const a = drones[i];
      if (a.bench || a.off) continue;
      for (let j = i + 1; j < drones.length; j++) {
        const b = drones[j];
        if (b.bench || b.off) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= limit) continue;
        if (pass === 2 && !cfg.rings && cfg.inner < 2 * BALL_R && Math.abs(dz) < 1e-8 && Math.abs(Math.abs(a.z) - cfg.ring.z) < 1e-8 && Math.hypot(a.x, a.y - cfg.ring.y) < cfg.inner && Math.hypot(b.x, b.y - cfg.ring.y) < cfg.inner) {
          const sign = Math.sign(a.z0 - b.z0) || Math.sign(b.vz - a.vz) || -attackDir(a.team);
          a.z += sign * 1e-3;
          b.z -= sign * 1e-3;
        }
        separateDrones(a, b, false);
        moved |= 1 << a.id | 1 << b.id;
      }
    }
    if (!moved) return;
    for (const d of drones) if (moved & 1 << d.id) collideArena(d, cfg);
  }
}
function updateDownwash(drones) {
  for (const d of drones) d.wash = 0;
  for (const lo of drones) for (const hi of drones) {
    if (lo === hi || lo.bench || hi.bench || lo.off || hi.off) continue;
    const dy = hi.y - lo.y, span = 9 * BALL_R, width = 2.25 * BALL_R;
    if (dy <= 0 || dy >= span) continue;
    const h = Math.hypot(hi.x - lo.x, hi.z - lo.z);
    if (h >= width) continue;
    const vertical = Math.min(1, dy / (2 * BALL_R), (span - dy) / (span - 2 * BALL_R));
    lo.wash = Math.max(lo.wash, (1 - h / width) * vertical);
  }
}
var Sim = class {
  constructor(opt = {}) {
    this.opt = { ...DEFAULTS, ...opt };
    this.cfg = simConfig(this.opt);
    this.drones = [];
    for (let i = 0; i < 6; i++) this.drones.push(makeDrone(i, i < 3 ? 0 : 1, i % 3));
    this.human = new Array(6).fill(false);
    this.inputs = this.drones.map(emptyInput);
    this.brains = this.drones.map((d) => newBrain(d));
    this.stats = this.drones.map(() => ({ g: 0, s: 0, k: 0, f: 0 }));
    this.score = [0, 0];
    this.sets = [0, 0];
    this.setNo = 1;
    this.pens = [0, 0];
    this.phase = "ready";
    this.timer = 0;
    this.time = 0;
    this.tick = 0;
    this.pen = null;
    this.winner = -1;
    this.events = [];
    this.prev = this.drones.map(() => 0);
    this.thru = this.drones.map(() => 0);
    this.front = [];
    this.lastHit = this.drones.map(() => ({ by: -1, t: -9 }));
    if (this.opt.mode === "free") for (let i = 1; i < 6; i++) this.drones[i].bench = true;
    this.place();
  }
  place() {
    this.goalTick = [-Infinity, -Infinity];
    this.blocks = this.drones.map(() => null);
    for (const d of this.drones) {
      if (d.bench) {
        d.x = 0;
        d.y = -50;
        d.z = 0;
        continue;
      }
      const own = -attackDir(d.team);
      Object.assign(d, {
        x: [0, -0.7, 0.7][d.role] * own,
        y: BALL_R,
        z: own * (this.cfg.A.hz - 0.45),
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: d.team === 0 ? 0 : Math.PI,
        yr: 0,
        pit: 0,
        rol: 0,
        boost: 1,
        bt: 0,
        stun: 0,
        wash: 0,
        armed: true,
        ringT: 0,
        outSince: null,
        saveT: 0,
        off: false,
        pb: 0
      });
      this.brains[d.id] = newBrain(d);
      this.prev[d.id] = d.z;
      this.thru[d.id] = 0;
      this.front[d.id] = true;
    }
  }
  start() {
    this.so = null;
    this.queue = [];
    this.tick = 0;
    this.events.length = 0;
    this.score = [0, 0];
    this.sets = [0, 0];
    this.setNo = 1;
    this.pens = [0, 0];
    this.winner = -1;
    this.stats = this.drones.map(() => ({ g: 0, s: 0, k: 0, f: 0 }));
    this.beginSet();
  }
  beginSet() {
    this.score = [0, 0];
    this.pens = [0, 0];
    this.over = false;
    this.pen = null;
    this.place();
    this.phase = "count";
    this.timer = 3.6;
    this.time = this.opt.minutes * 60;
  }
  ev(k, o = {}) {
    this.events.push({ k, ...o });
  }
  canScore(d) {
    return this.opt.mode !== "standard" || d.role === 0;
  }
  eligible(d) {
    return this.canScore(d) && (this.opt.mode === "standard" ? this.drones.every((q) => q.team !== d.team || q.armed) : d.armed);
  }
  step() {
    if (this.phase === "end") return;
    this.tick++;
    const dt = DT;
    if (this.phase === "count") {
      const a = Math.ceil(this.timer);
      this.timer = countDown(this.timer);
      const b = Math.ceil(this.timer);
      if (a !== b && b > 0 && b <= 3) this.ev("beep", { n: b });
      if (this.timer <= 0) {
        this.phase = "play";
        this.ev("go");
      }
    } else if (this.phase === "play") {
      if (this.opt.mode !== "free") {
        const a = Math.ceil(this.time);
        this.time = countDown(this.time);
        const b = Math.ceil(this.time);
        if (a !== b && b > 0 && b <= 10) this.ev("tick", { n: b });
        if (this.time <= 0) {
          this.time = 0;
          this.endRegular();
        }
      } else this.time += dt;
    } else if (this.phase === "pen") this.stepPenaltyClock();
    else if (this.phase === "pause") {
      this.timer = countDown(this.timer);
      if (this.timer <= 0) this.next();
    }
    const live = this.phase === "play" || this.phase === "pen" && this.pen.live;
    if (!live) return;
    for (const d of this.drones) {
      if (d.bench || d.off) continue;
      const inp = this.human[d.id] ? this.inputs[d.id] : think(this, d, this.brains[d.id], dt);
      stepDrone(d, inp, this.cfg, dt, this.events);
    }
    this.collideDrones(true);
    this.wash();
    this.checkGoals();
    this.confirmBlocks();
    if (this.opt.mode === "standard" && (this.phase === "play" || this.pen?.live)) this.checkRingFoul(dt);
    if (this.phase === "play" && this.opt.mode !== "free") this.referee();
    for (const d of this.drones) this.prev[d.id] = d.z;
  }
  // AI 裁判：得分後 5 秒還沒退回中線就警告，之後每 4 秒再警告一次
  referee() {
    for (const d of this.drones) {
      if (d.armed || d.bench || d.off) {
        d.outSince = null;
        continue;
      }
      d.outSince ??= this.tick;
      const overdue = this.tick - d.outSince - Math.round(5 / DT);
      const repeat = Math.round(4 / DT);
      if (overdue >= 0 && overdue % repeat === 0) this.ev("recall", { id: d.id, n: 1 + overdue / repeat });
    }
  }
  collideDrones(swept = false) {
    const D = this.drones;
    let touched = 0;
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
      const a = D[i], b = D[j];
      if (a.bench || b.bench || a.off || b.off) continue;
      const contact = separateDrones(a, b, swept);
      if (!contact) continue;
      touched |= 1 << i | 1 << j;
      const { nx, ny, nz } = contact;
      const va = a.vx * nx + a.vy * ny + a.vz * nz, vb = b.vx * nx + b.vy * ny + b.vz * nz, rel = va - vb;
      if (rel <= 0) continue;
      const az = a.vz, bz = b.vz;
      const J = rel * 0.5 * 1.7;
      a.vx -= J * nx;
      a.vy -= J * ny;
      a.vz -= J * nz;
      b.vx += J * nx;
      b.vy += J * ny;
      b.vz += J * nz;
      if (rel > 0.5) this.ev("hit", { a: i, b: j, v: +rel.toFixed(2), nx: +nx.toFixed(2), ny: +ny.toFixed(2), nz: +nz.toFixed(2) });
      this.lastHit[i] = { by: j, t: this.tick };
      this.lastHit[j] = { by: i, t: this.tick };
      if (this.cfg.boost && a.team !== b.team && rel > 3.2) {
        const A = a.bt > 0, B = b.bt > 0;
        const tied = A && B && Math.abs(va + vb) < 1e-9;
        const hitB = A && (!B || va > -vb), victim = hitB ? b : B ? a : null, by = hitB ? a : b;
        if (!tied && victim && victim.stun <= 0) {
          victim.stun = 0.9;
          victim.bt = 0;
          this.stats[by.id].k++;
          this.ev("stun", { id: victim.id, by: by.id });
        }
      }
      if (a.team !== b.team && rel > 1.4) for (const [p, q] of [[a, b], [b, a]]) {
        const dir = attackDir(q.team), gz = dir * this.cfg.ring.z;
        if ((q === a ? az : bz) * dir <= 0 || (q.z - p.z) * dir > 1e-9) continue;
        if (q.z * dir >= this.cfg.ring.z + BALL_R - 1e-9) continue;
        if (this.eligible(q) && Math.hypot(q.x, q.y - this.cfg.ring.y, q.z - gz) < 2) {
          this.blocks[q.id] = { by: p.id, player: this.human[p.id], tick: this.tick };
        }
      }
    }
    settleContacts(D, touched, this.cfg, this.events);
  }
  confirmBlocks() {
    if (this.phase !== "play" && !this.pen?.live) return;
    for (const q of this.drones) {
      const hit = this.blocks[q.id];
      if (!hit) continue;
      const dir = attackDir(q.team), age = (this.tick - hit.tick) * DT;
      const past = q.z * dir >= this.cfg.ring.z + BALL_R;
      if (age < 0.5) continue;
      const stopped = q.vz * dir <= 0 || !past && q.vz * dir < 0.15 && q.z * dir + q.vz * dir / BASE_DRAG < this.cfg.ring.z + BALL_R;
      if (!stopped && !past && age < 2.5) continue;
      this.blocks[q.id] = null;
      const p = this.drones[hit.by];
      if (!stopped && !past || !this.eligible(q) || p.saveT && this.tick - p.saveT <= 240) continue;
      p.saveT = this.tick;
      this.stats[p.id].s++;
      this.ev("save", { id: p.id, player: hit.player });
    }
  }
  wash() {
    updateDownwash(this.drones);
  }
  checkGoals() {
    const crossings = [];
    for (const d of this.drones) {
      if (d.bench || d.off || this.pen && d.id !== this.pen.sid) continue;
      const dir = attackDir(d.team), from = this.prev[d.id] * dir, to = d.z * dir;
      if (to < 0 && (!d.armed || from >= 0)) {
        crossings.push({ d, back: true, at: from <= 0 ? 0 : from / (from - to) });
      }
      if (!hasGoal(this.cfg, 1 - d.team)) continue;
      if (from >= this.cfg.ring.z + BALL_R) this.front[d.id] = false;
      if (Math.min(from, to) <= this.cfg.ring.z - BALL_R) this.front[d.id] = true;
      if (from < this.cfg.ring.z && to >= this.cfg.ring.z) {
        this.thru[d.id] = this.front[d.id] && Math.hypot(d.x, d.y - this.cfg.ring.y) < this.cfg.inner;
      }
      if (to < this.cfg.ring.z) this.thru[d.id] = false;
      if (to >= this.cfg.ring.z + BALL_R) {
        this.front[d.id] = false;
        if (!this.thru[d.id]) continue;
        this.thru[d.id] = false;
        if (this.pen) return this.finishPenalty(true);
        crossings.push({ d, back: false, at: (this.cfg.ring.z + BALL_R - from) / (to - from) });
      }
    }
    crossings.sort((a, b) => a.at - b.at);
    for (let start = 0; start < crossings.length; ) {
      let end = start + 1;
      while (end < crossings.length && crossings[end].at - crossings[start].at <= 1e-9) end++;
      for (let i = start; i < end; i++) {
        const { d, back } = crossings[i];
        if (!back || d.armed) continue;
        d.armed = true;
        if (this.opt.mode !== "standard") this.ev("armed", { id: d.id });
        else if (this.drones.every((q) => q.team !== d.team || q.armed)) this.ev("armed", { id: d.team * 3, team: d.team });
      }
      for (let i = start; i < end; i++) {
        const { d, back, at } = crossings[i];
        if (!back) this.goalBy(d, at);
      }
      if (this.over && this.score[0] !== this.score[1]) return this.closeSet();
      start = end;
    }
  }
  goalBy(d, at = 1) {
    this.blocks[d.id] = null;
    if (!this.canScore(d)) {
      this.ev("nogoal", { id: d.id, why: "role" });
      return;
    }
    const std = this.opt.mode === "standard";
    if (!this.eligible(d)) {
      this.ev("nogoal", { id: d.id, why: "arm" });
      if (std) this.foul(d, "early");
      return;
    }
    this.score[d.team]++;
    this.stats[d.id].g++;
    this.goalTick[d.team] = this.tick;
    this.ev("goal", { id: d.id, team: d.team });
    if (std) {
      for (const q of this.drones) if (q.team === d.team) {
        const z0 = this.prev[q.id], dir = attackDir(q.team);
        const z = (z0 + (q.z - z0) * at) * dir;
        q.armed = z < 0 || Math.abs(z) <= 1e-9 && (q.z - z0) * dir < 0;
      }
    } else d.armed = false;
    for (const q of this.drones) {
      if (q.team === d.team && (std || q === d)) q.outSince = q.armed ? null : this.tick;
    }
  }
  foul(d, why) {
    const to = 1 - d.team, awarded = !isTimedMatch(this.opt) && this.pens[to] < PEN_LIMIT;
    this.stats[d.id].f++;
    if (awarded) this.pens[to]++;
    this.ev("foul", { id: d.id, why, to, awarded });
  }
  checkRingFoul(dt) {
    for (const d of this.drones) {
      if (d.role === 0 || d.off || d.bench) continue;
      const gz = -attackDir(d.team) * this.cfg.ring.z;
      const inRing = Math.abs(d.z - gz) < BALL_R + this.cfg.ring.tube && Math.hypot(d.x, d.y - this.cfg.ring.y) < this.cfg.inner;
      if (d.ringT < 0) {
        d.ringT = -countDown(-d.ringT, dt) || 0;
        continue;
      }
      if (!inRing) {
        d.ringT = Math.max(0, d.ringT - dt * 2);
        continue;
      }
      const was = d.ringT;
      d.ringT += dt;
      if (was < 0.4 && d.ringT >= 0.4) this.ev("warn", { id: d.id });
      if (d.ringT >= 1.5 - 1e-9) {
        if (this.pen) {
          d.ringT = 0;
          const side = this.drones[this.pen.sid].x >= 0 ? -1 : 1;
          Object.assign(d, { x: side * (this.cfg.inner + 0.65), z: gz, vx: 0, vy: 0, vz: 0, pit: 0, rol: 0 });
          this.ev("pushed", { id: d.id });
        } else {
          d.ringT = -2;
          this.foul(d, "ring");
        }
      }
    }
  }
  // 一局時間到
  endRegular() {
    this.ev("whistle", { long: 1 });
    if (isTimedMatch(this.opt)) return this.closeSet();
    if (this.opt.mode === "attack") {
      if (this.score[0] === this.score[1] && !this.over) {
        this.over = true;
        this.time = GOLDEN_SECONDS;
        this.ev("golden");
        return;
      }
      this.closeSet();
      return;
    }
    this.queue = [];
    for (const t of [0, 1]) for (let i = 0; i < Math.min(PEN_LIMIT, this.pens[t]); i++) this.queue.push({ team: t, so: false });
    this.afterPenalties();
  }
  afterPenalties() {
    if (this.queue.length) return this.startPenalty(this.queue.shift());
    const last = this.opt.sets === 1 || this.setNo >= this.opt.sets;
    const s = [...this.sets];
    if (this.score[0] !== this.score[1]) s[this.score[0] > this.score[1] ? 0 : 1]++;
    if (last && s[0] === s[1]) {
      if (!this.so) {
        this.so = { n: 0, g: [0, 0] };
        this.ev("shootout");
      }
      const o = this.so;
      const decided = o.n >= 6 && o.n % 2 === 0 && o.g[0] !== o.g[1] || o.n >= SHOOTOUT_LIMIT;
      if (!decided) {
        const team = o.n % 2;
        o.n++;
        return this.startPenalty({ team, so: true });
      }
    }
    this.closeSet();
  }
  startPenalty(q) {
    this.phase = "pen";
    this.pen = { ...q, sid: q.team * 3, did: (1 - q.team) * 3 + 1, live: false, t: 2.6 };
    this.place();
    for (const d of this.drones) {
      const own = -attackDir(d.team);
      d.off = parked(this.pen, d.id);
      if (d.id === this.pen.sid) Object.assign(d, { x: 0, y: this.cfg.ring.y - 0.4, z: 0 });
      else if (d.id === this.pen.did) Object.assign(d, { x: 0, y: this.cfg.ring.y, z: own * (this.cfg.ring.z - 0.65) });
      else Object.assign(d, { x: (d.role === 2 ? 1 : -1) * (this.cfg.A.hx - 0.5), z: own * (d.team === q.team ? this.cfg.A.hz - 0.45 : 0.55) });
      this.prev[d.id] = d.z;
    }
    this.ev("penalty", { team: q.team, so: q.so ? 1 : 0 });
  }
  stepPenaltyClock() {
    const p = this.pen;
    p.t = countDown(p.t);
    if (p.done) {
      if (p.t <= 0) this.afterPenalties();
      return;
    }
    if (!p.live) {
      if (p.t <= 0) {
        p.live = true;
        p.t = 10;
        this.ev("go");
      }
      return;
    }
    if (p.t <= 0) this.finishPenalty(false);
  }
  finishPenalty(ok) {
    this.blocks[this.pen.sid] = null;
    const p = this.pen;
    p.live = false;
    p.done = true;
    p.t = 1.8;
    p.ok = ok;
    if (ok) {
      this.goalTick[p.team] = this.tick;
      this.stats[p.sid].g++;
      if (p.so) this.so.g[p.team]++;
      else this.score[p.team]++;
    }
    this.ev("penend", { team: p.team, ok: ok ? 1 : 0 });
  }
  closeSet() {
    const [a, b] = this.score, w = a > b ? 0 : b > a ? 1 : -1;
    if (w >= 0) this.sets[w]++;
    const need = Math.floor(this.opt.sets / 2) + 1;
    let over = this.setNo >= this.opt.sets || this.sets[0] >= need || this.sets[1] >= need;
    this.pen = null;
    for (const d of this.drones) d.off = false;
    if (over) {
      this.winner = this.opt.sets === 1 ? w : this.sets[0] > this.sets[1] ? 0 : this.sets[1] > this.sets[0] ? 1 : -1;
      if (this.winner < 0 && this.so && this.so.g[0] !== this.so.g[1]) this.winner = this.so.g[0] > this.so.g[1] ? 0 : 1;
      this.phase = "end";
      this.ev("end", { w: this.winner });
    } else {
      this.phase = "pause";
      this.timer = 8;
      this.ev("setend", { w });
    }
  }
  next() {
    this.setNo++;
    this.beginSet();
  }
  // 旗號是比賽狀態，不靠收到進球事件才播放。暫停、重連和換人時仍看得到正確角度。
  // 只有標準攻守與個人回場練習需要等全隊。全攻擊球不以一支旗限制其他球員。
  signals() {
    return [0, 1].map((team) => {
      const pending = this.phase === "play" && this.opt.mode !== "attack" ? this.drones.filter((d) => d.team === team && !d.bench && !d.off && !d.armed).length : 0;
      const penaltyGoal = this.phase === "pen" && this.pen?.ok && this.pen.team === team;
      const raised = (this.tick - this.goalTick[team]) * DT < GOAL_SIGNAL_SECONDS;
      const angle = raised && (pending || penaltyGoal) ? 180 : pending ? 90 : 0;
      return { angle, pending };
    });
  }
  // 給瀏覽器的狀態。數字取到小數三位，省流量。
  snapshot() {
    const r = (v) => Math.round(v * 1e3) / 1e3;
    return {
      p: this.phase,
      tm: r(this.phase === "count" || this.phase === "pause" ? this.timer : this.time),
      sc: this.score,
      st: this.sets,
      sn: this.setNo,
      pe: this.pens,
      ov: this.over ? 1 : 0,
      w: this.winner,
      h: this.human.map((v) => v ? 1 : 0),
      pn: this.pen ? { team: this.pen.team, so: this.pen.so ? 1 : 0, live: this.pen.live ? 1 : 0, t: r(Math.max(0, this.pen.t)), sid: this.pen.sid, did: this.pen.did } : 0,
      so: this.so ? this.so.g : 0,
      flags: this.signals(),
      d: this.drones.map((d) => [r(d.x), r(d.y), r(d.z), r(d.vx), r(d.vy), r(d.vz), r(d.yaw), r(d.yr), r(d.pit), r(d.rol), r(d.boost), r(d.bt), r(d.stun), r(d.wash), d.armed ? 1 : 0, r(d.ringT), d.pb ? 1 : 0]),
      s: this.phase === "end" ? this.stats : 0
    };
  }
};
var SKILL = [
  { gear: 0, react: 0.36, err: 0.21, boost: 0.1, push: 0.75, rest: 18, gap: 0.85 },
  { gear: 1, react: 0.21, err: 0.11, boost: 0.4, push: 0.85, rest: 10, gap: 0.68 },
  { gear: 2, react: 0.1, err: 0.04, boost: 0.9, push: 1, rest: 4, gap: 0.56 }
];
function newBrain(d) {
  return { t: 0, tx: 0, ty: 1.5, tz: 0, face: null, ph: d.id * 1.7, state: "line", side: d.id % 2 ? 1 : -1, wait: 0 };
}
function think(sim, d, b, dt) {
  const sk = SKILL[sim.opt.ai] || SKILL[1];
  b.t -= dt;
  b.ph += dt;
  b.wait -= dt;
  if (b.t <= 0) {
    b.t = sk.react * (0.7 + Math.random() * 0.6);
    decide(sim, d, b, sk);
  }
  {
    const { hx, h, hz } = sim.cfg.A;
    b.tx = clamp(b.tx, -hx + BALL_R, hx - BALL_R);
    b.ty = clamp(b.ty, BALL_R, h - BALL_R);
    b.tz = clamp(b.tz, -hz + BALL_R, hz - BALL_R);
  }
  const ex = b.tx - d.x, ey = b.ty - d.y, ez = b.tz - d.z;
  const face = b.face == null ? d.team === 0 ? 0 : Math.PI : b.face;
  const dy = wrap(face - d.yaw);
  const kP = b.fast ? 3.2 : 2, lim = b.guard ? [1.5, 1.9, 2][sim.opt.ai] : b.fast ? 6 : 3.4, m = Math.hypot(ex, ez) || 1;
  const sp = Math.min(lim, m * kP), wx = ex / m * sp, wz = ez / m * sp;
  const ax = (wx - d.vx) * 0.55, az = (wz - d.vz) * 0.55;
  const s = Math.sin(d.yaw), c = Math.cos(d.yaw);
  const cl = (v) => clamp(v * sk.push, -1, 1);
  const inp = { p: cl(-s * ax - c * az), r: cl(c * ax - s * az), t: cl(ey * 1.9 - d.vy * 0.25), y: clamp(-dy * 1.6, -1, 1), b: 0, g: sk.gear };
  if (b.ram && d.boost >= 1 && Math.abs(dy) < 0.25) {
    inp.b = 1;
    b.ram = false;
  }
  return inp;
}
function decide(sim, d, b, sk) {
  const dir = attackDir(d.team), gz = dir * sim.cfg.ring.z, foes = sim.drones.filter((q) => q.team !== d.team && !q.bench && !q.off);
  const err = () => (Math.random() - 0.5) * 2 * sk.err;
  b.fast = false;
  b.ram = false;
  b.face = null;
  b.guard = false;
  const std = sim.opt.mode === "standard", pen = sim.phase === "pen";
  if (!d.armed) b.was = false;
  const teamArmed = std ? sim.drones.every((q) => q.team !== d.team || q.armed) : d.armed;
  if (std && !pen && !teamArmed && d.z * dir > -0.3) return goHome(sim, d, b, dir);
  if (std && d.role !== 0) return defend(sim, d, b, dir, foes, err);
  if (std && !pen && teamArmed && d.z * dir < 0.5) {
    if (!b.set) {
      b.set = true;
      b.wait = sk.rest * 0.35 * (0.6 + Math.random() * 0.8);
    }
    if (b.wait > 0) {
      b.tx = b.side * 0.75 + Math.sin(b.ph) * 0.35;
      b.ty = sim.cfg.ring.y - 0.4;
      b.tz = -dir * 0.9;
      return;
    }
  } else if (d.z * dir > sim.cfg.ring.z - 0.75) b.set = false;
  if (!teamArmed && !pen) {
    if (d.z * dir > -0.4) return goHome(sim, d, b, dir);
    b.tx = b.side * 1.2;
    b.ty = sim.cfg.ring.y;
    b.tz = -dir * 0.8;
    return;
  }
  if (!std && !pen && sim.phase === "play") {
    if (b.was === false) {
      b.wait = sk.rest * (0.6 + Math.random() * 0.8);
      b.side = Math.random() < 0.5 ? -1 : 1;
    }
    b.was = true;
    if (b.first === void 0) {
      b.first = 1;
      b.wait = sk.rest * Math.random();
    }
    if (b.wait > 0 && d.role !== 2) {
      b.tx = b.side * 0.95 + Math.sin(b.ph * 0.7) * 0.4;
      b.ty = sim.cfg.ring.y + Math.sin(b.ph) * 0.4;
      b.tz = -dir * 1.2;
      return;
    }
  }
  if (!std && d.role === 2 && !pen) {
    const threat = foes.find((q) => q.armed && q.z * dir < -1.1);
    if ((threat || b.wait > 0) && d.z * dir < sim.cfg.ring.z - 0.3) return defend(sim, d, b, dir, foes, err);
  }
  const z = (d.z - gz) * dir, off = Math.hypot(d.x, d.y - sim.cfg.ring.y);
  if (z > -0.15) {
    if (off < sim.cfg.inner && z < 0.5) {
      b.tx = 0;
      b.ty = sim.cfg.ring.y;
      b.tz = gz + dir * 0.9;
      b.fast = true;
      return;
    }
    b.tx = b.side * 1.1;
    b.ty = sim.cfg.ring.y - 0.45;
    b.tz = gz - dir * 1;
    return;
  }
  const blocker = foes.find((q) => (q.z - d.z) * dir > 0 && (q.z - d.z) * dir < 1.2 && Math.hypot(q.x - d.x, q.y - d.y) < 0.34);
  const room = sim.cfg.inner - BALL_R, tol = room * 0.85;
  if (std && sim.cfg.inner === RING_INNER.std && z > -1.9) {
    const lined = Math.hypot(d.x + d.vx * 0.16, d.y - sim.cfg.ring.y + d.vy * 0.1) < tol;
    b.commit = Math.max(0, (b.commit || 0) - b.t);
    if (b.commit || lined && Math.abs(d.vx) < 0.32) {
      if (!b.commit) b.commit = 1.35;
      b.tx = 0;
      b.ty = sim.cfg.ring.y;
      b.tz = gz + dir * 0.7;
      b.fast = true;
      return;
    }
    if (blocker && !(b.reset > 0)) {
      b.reset = 3.6;
      b.sway = 0.5;
      b.side = blocker.x > d.x ? -1 : 1;
    }
    b.reset = Math.max(0, (b.reset || 0) - b.t);
    b.sway = Math.max(0, (b.sway || 0) - b.t);
    b.tx = b.sway ? b.side * 0.44 : 0;
    b.ty = sim.cfg.ring.y + (b.sway ? 0.25 : 0);
    b.tz = gz - dir * 0.83;
    return;
  }
  if (std && z > -1.9) {
    if (b.shot > 0) b.shot -= b.t;
    else if (b.fake > 0) {
      b.fake -= b.t;
      if (b.fake <= 0) b.shot = 1.7;
    } else if (blocker) {
      b.fake = 0.5 + Math.random() * 0.7;
      b.side = Math.random() < 0.5 ? -1 : 1;
      b.fy = (Math.random() - 0.5) * 1.2;
    }
    if (b.shot > 0) {
      const lined = off < tol * 1.3;
      b.tx = 0;
      b.ty = sim.cfg.ring.y;
      b.tz = lined ? gz + dir : gz - dir * 0.75;
      b.fast = true;
      return;
    }
    if (b.fake > 0) {
      b.tx = b.side * 0.8;
      b.ty = sim.cfg.ring.y + b.fy;
      b.tz = gz - dir * 0.7;
      b.fast = true;
      return;
    }
  }
  if (z > -1.45 && off < tol) {
    b.tx = err() * room;
    b.ty = sim.cfg.ring.y + err() * room;
    b.tz = gz + dir * 1;
    b.fast = true;
    if (sim.cfg.boost && blocker && Math.random() < sk.boost) {
      b.ram = true;
      b.face = Math.atan2(-(blocker.x - d.x), -(blocker.z - d.z));
    }
    return;
  }
  if (z > (std ? -0.32 : -0.55)) {
    b.tx = err();
    b.ty = sim.cfg.ring.y + err();
    b.tz = gz - dir * (std ? 0.75 : 0.95);
    return;
  }
  if (blocker) {
    b.side = blocker.x > d.x ? -1 : 1;
    b.tx = d.x + b.side * 0.65;
    b.ty = clamp(d.y + (d.id % 2 ? 0.4 : -0.4), 0.45, sim.cfg.A.h - 0.35);
    b.tz = d.z + dir * 0.85;
    return;
  }
  if (z < -1.9) {
    b.tx = b.side * 0.5 + Math.sin(b.ph) * 0.25;
    b.ty = sim.cfg.ring.y + Math.sin(b.ph * 1.3) * 0.25;
    b.tz = gz - dir * 1.1;
    b.fast = true;
    return;
  }
  b.tx = err() * room;
  b.ty = sim.cfg.ring.y + err() * room;
  b.tz = gz - dir * 0.86;
}
function goHome(sim, d, b, dir) {
  const past = d.z * dir > sim.cfg.ring.z - 0.28;
  const clearance = sim.cfg.inner + 2 * sim.cfg.ring.tube + BALL_R + 0.12;
  b.tx = b.side * (past ? clearance + 0.4 : 0.7);
  b.ty = sim.cfg.ring.y - 0.25;
  b.tz = past && Math.abs(d.x) < clearance ? d.z : -dir * 0.65;
  b.fast = Math.abs(d.x) >= clearance || !past;
}
function defend(sim, d, b, dir, foes, err) {
  const own = -dir * sim.cfg.ring.z;
  b.guard = true;
  const cand = foes.filter((q) => sim.canScore(q)).sort((p, q) => Math.abs(p.z - own) - Math.abs(q.z - own))[0];
  if (!cand) return;
  const near = Math.hypot(cand.x, cand.y - sim.cfg.ring.y, cand.z - own);
  const lead = sim.opt.ai * 0.12, px = cand.x + cand.vx * lead, py = cand.y + cand.vy * lead, pz = cand.z + cand.vz * lead;
  if (d.role === 1 || near < 0.9 + sim.opt.ai * 0.2) {
    const gap = (SKILL[sim.opt.ai] || SKILL[1]).gap, k = clamp(gap / (near || 1), 0.15, 0.75);
    b.tx = px * k + err() * 0.6;
    b.ty = sim.cfg.ring.y + (py - sim.cfg.ring.y) * k + err() * 0.6;
    b.tz = own + dir * Math.max(gap * 0.72, Math.abs(pz - own) * k * 0.8);
    if (d.role === 2) {
      b.tx = px;
      b.ty = py + 0.1;
      b.tz = pz - dir * 0.2;
      b.fast = true;
    }
    if (sim.opt.mode === "standard" && sim.cfg.inner === RING_INNER.std) {
      if (d.role === 2) {
        b.tz = dir * Math.max(dir * b.tz, 1.12 - sim.cfg.ring.z);
        b.tx += 0.17 * Math.sin(b.ph * 1.55);
      } else {
        b.tx += Math.sin(b.ph * 2.6) * [0.55, 0.43, 0.34][sim.opt.ai];
      }
    }
    b.fast = b.fast || near < 3;
  } else {
    b.tx = px;
    b.ty = py;
    b.tz = clamp(pz * dir, 1 - sim.cfg.ring.z, 0.5) * dir;
    b.fast = near < 5;
    if (sim.cfg.boost && Math.hypot(px - d.x, py - d.y, pz - d.z) < 2 && Math.random() < sim.opt.ai * 0.3) {
      b.ram = true;
      b.face = Math.atan2(-(px - d.x), -(pz - d.z));
    }
  }
}

// src/class-actions.js
function actionScope(rooms, action, id) {
  const targets = Array.from(rooms).filter((r) => {
    if (action === "stopall") return r.state === "play";
    if (action === "resetClass") return true;
    if (action === "classOpt") return r.managed;
    return r.id === id;
  });
  return JSON.stringify(targets.map((r) => {
    const key = [r.uid, r.game, r.state];
    if (action === "start" || action === "close") key.push(r.slots.some(Boolean));
    if (action === "classOpt") {
      const { mode, goal, minutes, sets, ai, timed, court } = r.opt;
      key.push(mode, goal, minutes, sets, ai, !!timed, court === "small");
    }
    return key;
  }));
}

// src/classroom.mjs
import { randomInt, randomUUID } from "node:crypto";

// src/room.mjs
import { randomBytes } from "node:crypto";
var BOTS = ["小隼", "阿鷹", "麻雀", "白鷺", "藍鵲", "黑鳶"];
var INPUT_TTL = 250;
var token = () => randomBytes(24).toString("base64url");
function neutral(c) {
  c.q = [];
  c.last = emptyInput();
  c.lastAt = -Infinity;
}
var Room = class {
  constructor(id, name, opt, managed, onChange, onEnd, assignment = "manual", match) {
    this.id = id;
    this.uid = token();
    this.name = name;
    this.opt = opt;
    this.managed = !!managed;
    this.assignment = assignment;
    this.match = match;
    this.held = false;
    this.onChange = onChange;
    this.onEnd = onEnd;
    this.slots = new Array(6).fill(null);
    this.members = /* @__PURE__ */ new Set();
    this.order = 0;
    this.idle = performance.now();
    this.state = "lobby";
    this.game = null;
    this.sim = null;
  }
  owner() {
    if (this.managed) return null;
    return this.slots.filter((c) => c && !c.off).sort((a, b) => a.joined - b.joined)[0] || null;
  }
  // 主控、教室大廳及記分板一律採用比賽當時的設定與決勝結果。
  result() {
    const s = this.sim;
    const { mode, minutes, sets, goal, ai, court } = s?.opt ?? this.opt;
    return {
      id: this.id,
      opt: { mode, minutes, sets, goal, ai, ...court === "small" ? { court } : {}, ...isTimedMatch(s?.opt ?? this.opt) ? { timed: true } : {} },
      sc: s ? [...s.score] : [0, 0],
      st: s ? [...s.sets] : [0, 0],
      so: s?.so ? [...s.so.g] : 0,
      w: s?.winner ?? -1,
      ...this.match && { match: this.match }
    };
  }
  // 比賽旗號直接取自模擬，不另設倒數。罰球只在進球後短暫舉旗、放下。
  flags() {
    const s = this.sim;
    if (s?.opt.mode !== "standard") return;
    if (s.phase === "play" || s.phase === "pen" && s.pen?.ok) return s.signals();
  }
  info() {
    const flags = this.flags();
    return {
      id: this.id,
      uid: this.uid,
      name: this.name,
      opt: this.opt,
      state: this.state,
      game: this.game,
      managed: this.managed,
      held: this.held,
      assignment: this.assignment,
      ...flags && { flags, penalty: this.sim.phase === "pen" },
      ...this.match && { match: this.match },
      names: this.state === "play" ? this.driverNames() : this.slots.map((c, i) => c?.name || BOTS[i]),
      slots: this.slots.map((c) => c ? { n: c.name, off: c.off ? 1 : 0, ready: !!c.ready } : 0),
      result: this.state === "end" ? this.result() : void 0,
      owner: this.slots.indexOf(this.owner() ?? void 0),
      score: this.sim?.score || [0, 0]
    };
  }
  notify(c, info = this.info()) {
    const me = this.slots.indexOf(c);
    c.send({ t: "room", r: info, me, seat: me >= 0 ? c.tok : void 0 });
  }
  push() {
    const info = this.info();
    for (const c of this.members) this.notify(c, info);
    this.onChange();
  }
  attach(c) {
    c.room = this;
    this.members.add(c);
  }
  take(c, slot, { name = c.name, prefer = 0 } = {}) {
    if (this.state === "play" || c.room && c.room !== this || c.host) return false;
    const old = this.slots.indexOf(c);
    if (old >= 0 && (this.assignment === "random" || this.match)) return false;
    if (slot == null) {
      if (old >= 0) return false;
      const count = (t) => this.slots.slice(t * 3, t * 3 + 3).filter(Boolean).length;
      const red = count(0), blue = count(1);
      const side = red === blue ? prefer : red < blue ? 0 : 1;
      slot = [0, 1, 2].map((i) => side * 3 + i).find((i) => !this.slots[i]);
    }
    if (!Number.isInteger(slot) || slot < 0 || slot >= 6 || this.slots[slot]) return false;
    if (old >= 0) this.slots[old] = null;
    else {
      c.name = name;
      c.confirmed = false;
      c.priorSeat = null;
      c.previousRooms = null;
      c.joined = ++this.order;
      c.tok = token();
      this.attach(c);
    }
    c.ready = false;
    this.slots[slot] = c;
    this.idle = null;
    this.push();
    return true;
  }
  setReady(c, value) {
    if (this.state === "play" || !this.slots.includes(c) || c.off || typeof value !== "boolean" || value === c.ready) return;
    c.ready = value;
    this.push();
  }
  rotate() {
    if (!this.managed || this.match || this.state === "play") return;
    for (const base of [0, 3]) {
      const team = this.slots.slice(base, base + 3);
      if (!team.some(Boolean)) continue;
      do {
        team.push(team.shift());
      } while (!team[0]);
      for (const c of team) if (c) c.ready = false;
      this.slots.splice(base, 3, ...team);
    }
    if (this.state === "end") this.stop();
    else this.push();
  }
  watch(c) {
    if (c.room || this.state === "lobby") return false;
    this.attach(c);
    this.notify(c);
    this.enterGame(c);
    return true;
  }
  driverNames() {
    return this.drivers.map((d) => d.row.n);
  }
  enterGame(c) {
    c.send({ t: "go", game: this.game, opt: this.sim.opt, names: this.driverNames() });
    if (this.final) c.send({ ...this.final, e: [], a: 0 });
    else if (this.held) c.send({ ...this.snapshot([]), a: c.ack || 0 });
  }
  detach(c, reserve = false, now = performance.now()) {
    const i = this.slots.indexOf(c);
    this.members.delete(c);
    c.room = null;
    if (i < 0) return;
    this.driver(i, null);
    neutral(c);
    c.ready = false;
    if (reserve) c.off = now;
    else this.slots[i] = null;
    if (!this.slots.some(Boolean)) this.idle = now;
    this.push();
  }
  restore(c, i) {
    const old = this.slots[i];
    if (!old?.off || c.room || c.host) return false;
    c.name = old.name;
    c.joined = old.joined;
    c.previousRooms = old.previousRooms;
    c.ready = false;
    c.tok = token();
    this.slots[i] = c;
    this.attach(c);
    this.driver(i, c);
    this.push();
    if (this.state === "play" || this.state === "end" && this.participants[i] === c.joined) this.enterGame(c);
    return true;
  }
  ticketSeat({ id, uid, seat }) {
    const current = this.id === id && this.uid === uid;
    return this.slots.findIndex((c) => c && (c.tok === seat || c.priorSeat === seat) && (current || this.match && Number.isInteger(id) && c.previousRooms?.get(uid) === id));
  }
  // 只在全輪完賽時由教室搬移。沿用憑證與斷線時刻，避免延長保留期或重連誤認。
  transfer(c, slot, from) {
    (c.previousRooms ??= /* @__PURE__ */ new Map()).set(from.uid, from.id);
    c.joined = ++this.order;
    c.ready = false;
    this.slots[slot] = c;
    this.idle = null;
    if (!c.off) this.attach(c);
  }
  // 比賽中禁止新玩家補位，同一席最多兩筆紀錄（原玩家與代打電腦）。
  // 交接時只歸入這一段的增量，球機統計仍由 Sim 負責。
  tally(i) {
    const last = this.drivers[i];
    if (!last) return;
    for (const k of ["g", "s", "k", "f"]) last.row[k] += this.sim.stats[i][k] - last.at[k];
  }
  driver(i, c) {
    if (this.state !== "play") return;
    if (c) {
      this.participants[i] = c.joined;
      neutral(c);
      c.ack = c.seq = 0;
    }
    const key = i * 2 + (c ? 0 : 1);
    const row = this.rows[key] ??= { i, n: c?.name || BOTS[i], bot: !c, g: 0, s: 0, k: 0, f: 0 };
    if (this.drivers[i]?.row !== row) {
      this.tally(i);
      this.drivers[i] = { row, at: { ...this.sim.stats[i] } };
    }
    this.sim.human[i] = !!c;
    this.sim.inputs[i] = emptyInput();
  }
  start() {
    if (this.held || this.state === "play" || this.match && this.state === "end") return;
    this.state = "play";
    this.game = token();
    this.final = null;
    this.rows = [];
    this.participants = [];
    this.drivers = [];
    this.ev = [];
    this.lastFlags = void 0;
    this.sim = new Sim(this.opt);
    this.sim.start();
    this.slots.forEach((c, i) => {
      if (c) c.ready = false;
      this.driver(i, c && !c.off ? c : null);
    });
    this.push();
    for (const c of this.members) this.enterGame(c);
  }
  setHeld(value) {
    if (this.held === value) return;
    this.held = value;
    if (this.state === "play") {
      this.ev.length = 0;
      this.slots.forEach((c, i) => {
        if (!c || c.off) return;
        neutral(c);
        c.ack = c.seq;
        this.sim.inputs[i] = emptyInput();
      });
    }
    this.push();
    if (this.state === "play") {
      const sn = this.snapshot([]);
      for (const c of this.members) c.send({ ...sn, a: c.ack || 0 });
    }
  }
  stop() {
    for (const c of this.members) if (!this.slots.includes(c)) {
      this.detach(c);
      c.send({ t: "watchEnd", uid: this.uid });
    }
    this.state = "lobby";
    this.sim = this.game = this.final = this.participants = this.drivers = this.rows = this.ev = null;
    this.push();
  }
  input(c, m, now = performance.now()) {
    if (this.held || this.state !== "play" || this.game !== m.game || !this.slots.includes(c) || c.off || !Number.isSafeInteger(m.q) || m.q <= c.seq) return;
    c.seq = m.q;
    if (m.t === "neutral") {
      neutral(c);
      c.ack = m.q;
      return;
    }
    if (now - c.lastAt > INPUT_TTL) neutral(c);
    c.lastAt = now;
    if (c.q.length >= 30) c.q.shift();
    c.q.push([m.q, cleanInput(m.i)]);
  }
  snapshot(events) {
    return { ...this.sim.snapshot(), t: "s", game: this.game, k: this.sim.tick, e: events, held: this.held };
  }
  step(now = performance.now()) {
    if (this.held || this.state !== "play") return;
    const s = this.sim;
    this.slots.forEach((c, i) => {
      if (!c || c.off) return;
      if (c.lastAt !== -Infinity && now - c.lastAt > INPUT_TTL) neutral(c);
      if (c.q.length > 5) c.q.splice(0, c.q.length - 3);
      const q = c.q.shift();
      if (q) [c.ack, c.last] = q;
      s.inputs[i] = c.last;
    });
    const [red, blue] = s.score;
    s.step();
    const flags = this.flags();
    if (red !== s.score[0] || blue !== s.score[1] || !!flags !== !!this.lastFlags || flags?.some((f, i) => f.angle !== this.lastFlags[i].angle || f.pending !== this.lastFlags[i].pending)) {
      this.onChange();
    }
    this.lastFlags = flags;
    for (const e of s.events) {
      if (["goal", "save", "foul", "stun", "recall"].includes(e.k)) {
        const driver = this.drivers[e.id];
        const original = e.k === "save" && typeof e.player === "boolean" && e.player !== s.human[e.id] ? this.rows[2 * e.id + (e.player ? 0 : 1)] : null;
        if (original) {
          original.s++;
          driver.at.s++;
        }
        delete e.player;
        e.name = (original || driver.row).n;
        if (e.k === "stun") e.byName = this.drivers[e.by].row.n;
      }
      this.ev.push(e);
    }
    s.events.length = 0;
    const ended = s.phase === "end";
    if (!ended && s.tick % 2 !== 0) return;
    const sn = this.snapshot(this.ev);
    this.ev = [];
    if (ended) {
      this.drivers.forEach((_, i) => this.tally(i));
      sn.rows = this.rows.filter(Boolean);
      this.state = "end";
      this.final = sn;
      this.onEnd?.(this);
    }
    const body = JSON.stringify(sn).slice(0, -1);
    for (const c of this.members) c.send(body + ',"a":' + (c.ack || 0) + "}", !ended);
    if (ended) this.push();
  }
};

// src/round-robin-model.js
function roundRobin(count, courts) {
  if (!Number.isInteger(count) || count < 2 || count > 24 || !Number.isInteger(courts) || courts < 1 || courts > 12) throw RangeError("請選 2 到 24 隊、1 到 12 個場地。");
  const teams = Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i));
  const size = count + count % 2;
  const ring = Array(size);
  for (let i = 0; i < size / 2; ++i) {
    ring[i] = 2 * i;
    ring[size - 1 - i] = 2 * i + 1;
  }
  const rounds = [];
  for (let r = 0; r < size - 1; ++r) {
    const games = [];
    let bye = null;
    for (let i = 0; i < size / 2; ++i) {
      const a = Math.min(ring[i], ring[size - 1 - i]), b = Math.max(ring[i], ring[size - 1 - i]);
      if (b === count) {
        bye = teams[a];
        continue;
      }
      const left = b - a < count / 2 || b - a === count / 2 && a % 2 === 0;
      games.push({ id: teams[a] + teams[b], red: teams[left ? a : b], blue: teams[left ? b : a] });
    }
    games.push(...games.splice(0, r % games.length));
    games.forEach((g, i) => {
      g.court = i % courts + 1;
      g.batch = Math.floor(i / courts) + 1;
    });
    rounds.push({ games, bye });
    ring.splice(1, 0, ring.pop());
  }
  return {
    teams,
    courts,
    rounds,
    total: count * (count - 1) / 2,
    batches: Math.ceil(Math.floor(count / 2) / courts)
  };
}

// src/league.mjs
var League = class {
  constructor(courts, roster) {
    this.schedule = roundRobin(courts * 2, courts);
    this.roster = roster;
    this.round = 1;
    this.scores = {};
  }
  get matches() {
    return this.schedule.rounds[this.round - 1].games.map(({ court, red, blue, id }) => ({ round: this.round, court, red, blue, id }));
  }
  get finished() {
    return this.matches.every((g) => Object.hasOwn(this.scores, g.id));
  }
  get complete() {
    return this.finished && this.round === this.schedule.rounds.length;
  }
  summary(withScores = false) {
    const { rounds, teams, total } = this.schedule;
    return {
      round: this.round,
      rounds: rounds.length,
      teams: teams.length,
      total,
      done: Object.keys(this.scores).length,
      finished: this.finished,
      complete: this.complete,
      ...withScores && { scores: { ...this.scores } }
    };
  }
  // 每輪由下一位同學當前鋒。即使有人缺席，其餘隊員的位置也不會因報到順序而改變。
  place(name) {
    const index = this.roster.indexOf(name);
    if (index < 0) return null;
    const team = this.schedule.teams[Math.floor(index / 3)];
    const match = this.matches.find((g) => g.red === team || g.blue === team);
    const position = (index % 3 - (this.round - 1) % 3 + 3) % 3;
    return { court: match.court, slot: position + (team === match.red ? 0 : 3) };
  }
  record(room) {
    const { round, id } = room.match;
    if (round !== this.round || room.state !== "end" || Object.hasOwn(this.scores, id)) return false;
    this.scores[id] = [...room.sim.score];
    return true;
  }
};

// src/classroom.mjs
var MAX_ROOMS = 12;
var MAX_ROSTER = MAX_ROOMS * 6;
var HISTORY_LIMIT = 120;
var seconds = (t) => Math.round(Math.max(0, t) * 1e3) / 1e3;
function penalties(s) {
  if (s?.phase === "play") return [...s.pens];
  const left = [0, 0];
  if (s?.phase === "pen") {
    for (const q of s.queue) if (!q.so) left[q.team]++;
    if (!s.pen.so && !s.pen.done) left[s.pen.team]++;
  }
  return left;
}
function boardRoom(r) {
  const s = r.sim, pen = s?.pen, flags = r.flags();
  const online = r.slots.filter((c) => c && !c.off);
  const timer = !s ? r.opt.minutes * 60 : s.phase === "count" || s.phase === "pause" ? s.timer : s.time;
  return {
    ...r.result(),
    managed: r.managed,
    state: r.state,
    online: online.length,
    ready: online.filter((c) => c.ready).length,
    offline: r.slots.filter((c) => c?.off).length,
    p: s?.phase ?? "lobby",
    tm: seconds(timer),
    sn: s?.setNo ?? 1,
    pe: penalties(s),
    ov: s?.over ? 1 : 0,
    ...flags && { flags },
    pn: pen ? { team: pen.team, so: pen.so ? 1 : 0, live: pen.live ? 1 : 0, t: seconds(pen.t), ...pen.done ? { done: 1, ok: pen.ok ? 1 : 0 } : {} } : 0
  };
}
var Classroom = class {
  constructor(onChange, hasTeacher = () => false) {
    this.onChange = onChange;
    this.hasTeacher = hasTeacher;
    this.rooms = /* @__PURE__ */ new Map();
    this.nextId = 1;
    this.classroom = false;
    this.classId = "";
    this.intro = "";
    this.introRev = 0;
    this.assignment = "manual";
    this.league = null;
    this.roster = [];
    this.waiting = /* @__PURE__ */ new Set();
    this.held = false;
    this.history = [];
    this.round = 0;
  }
  flags() {
    return {
      classroom: this.classroom,
      held: this.held,
      teacher: this.hasTeacher(),
      assignment: this.assignment
    };
  }
  // 名單只送給遊戲連線。投影端只知道等候人數。
  lobby() {
    return {
      ...this.flags(),
      classId: this.classId,
      roster: this.roster,
      waiting: Array.from(this.waiting, (c) => c.name),
      intro: this.intro,
      introRev: this.introRev,
      ...this.league && { league: this.league.summary() }
    };
  }
  // 第一堂課不建立房間或名單。即使兩個主控先後切回相同狀態，也不重放舊指令。
  setIntro(value, from, rev) {
    if (this.rooms.size || !["", "listen", "practice"].includes(value) || value && !this.hasTeacher() || from !== this.intro || rev !== this.introRev || value === from) return false;
    this.intro = value;
    this.introRev++;
    this.onChange();
    return true;
  }
  scoreboard(urls) {
    return {
      ...this.flags(),
      waitingCount: this.waiting.size,
      urls,
      ...this.intro && { intro: this.intro },
      rooms: Array.from(this.rooms.values(), boardRoom),
      history: [...this.history],
      ...this.league && { league: this.league.summary(true) }
    };
  }
  record(r) {
    if (r.match && (this.rooms.get(r.id) !== r || !this.league?.record(r))) return;
    this.history.push({ ...r.result(), round: ++this.round });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }
  create(name, opt, managed) {
    if (this.intro || this.league || this.rooms.size >= MAX_ROOMS || this.classroom && !managed) return null;
    const id = this.nextId++;
    const r = new Room(
      id,
      name || "第 " + id + " 場",
      opt,
      managed,
      this.onChange,
      (room) => this.record(room),
      this.assignment
    );
    r.held = this.held;
    this.rooms.set(id, r);
    this.onChange();
    return r;
  }
  prepare(count, opt, roster = [], assignment = "manual") {
    if (this.intro || this.rooms.size || !Number.isInteger(count) || count < 1 || count > MAX_ROOMS) return false;
    if (assignment === "league" && (!Array.isArray(roster) || roster.length < 4 || count !== Math.ceil(roster.length / 6) || new Set(roster).size !== roster.length)) return false;
    this.classroom = true;
    this.classId = randomUUID();
    this.roster = roster;
    this.assignment = assignment;
    if (assignment === "league") {
      this.league = new League(count, roster);
      this.#leagueRooms({ ...opt, sets: 1, timed: true, minutes: [1, 3, 5].includes(opt.minutes) ? opt.minutes : 1 });
      this.onChange();
      return true;
    }
    for (let i = 0; i < count; i++) this.create("", { ...opt }, true);
    return true;
  }
  #leagueRooms(opt) {
    for (const match of this.league.matches) {
      const id = match.court;
      const name = "第 " + id + " 場 · " + match.red + " 對 " + match.blue;
      this.rooms.set(id, new Room(
        id,
        name,
        { ...opt },
        true,
        this.onChange,
        (room) => this.record(room),
        "league",
        match
      ));
      this.nextId = Math.max(this.nextId, id + 1);
    }
  }
  leagueNext(round) {
    const league = this.league;
    if (!league || league.round !== round || !league.finished || league.complete || this.held || this.playing) return false;
    const old = [...this.rooms.values()];
    this.rooms.clear();
    league.round++;
    this.#leagueRooms(old[0].opt);
    for (const r of old) {
      for (const c of r.members) if (!r.slots.includes(c)) {
        c.room = null;
        c.send({ t: "watchEnd", uid: r.uid });
      }
      for (const c of r.slots) if (c) {
        const { court, slot } = league.place(c.name);
        this.rooms.get(court).transfer(c, slot, r);
      }
      r.members.clear();
      r.slots.fill(null);
    }
    for (const r of this.rooms.values()) r.push();
    return true;
  }
  used(name) {
    for (const c of this.waiting) if (c.name === name) return true;
    for (const r of this.rooms.values()) if (r.slots.some((c) => c?.name === name)) return true;
    return false;
  }
  addNames(names) {
    if (this.league || !this.classroom || !this.roster.length || !names.length || this.roster.length + names.length > MAX_ROSTER || names.some((name) => this.roster.includes(name) || this.used(name))) return false;
    this.roster = [...this.roster, ...names];
    this.onChange();
    return true;
  }
  nameError(name) {
    if (!name) return "請先填寫姓名。";
    if (name.length > 10) return "請將姓名縮短到 10 字以內。";
    if (!this.roster.length) return "";
    if (!this.roster.includes(name)) return "請選擇老師名單上的姓名。";
    if (this.used(name)) return "這個姓名已有人入座、排隊或正在重連。請選自己的姓名。";
    return "";
  }
  get freeSeats() {
    let total = 0;
    for (const r of this.rooms.values()) if (r.managed) total += r.slots.filter((s) => !s).length;
    return total;
  }
  wait(c, name) {
    if (this.league) return "單循環賽請選自己的座號，按「加入固定隊」。";
    if (c.host || c.room) return "請先離開目前的場地再排隊。";
    if (this.waiting.has(c)) return c.name === name ? "" : "請先取消排隊再更換姓名。";
    if (!this.hasTeacher()) return "老師尚未上線，請稍後再排隊。";
    if (this.playing) return "請等所有比賽結束再排隊。";
    const error = this.nameError(name);
    if (error) return error;
    if (this.freeSeats <= this.waiting.size) return "目前沒有可分配的座位，請等老師開場。";
    c.name = name;
    this.waiting.add(c);
    this.onChange();
    return "";
  }
  cancelWait(c) {
    if (this.waiting.delete(c)) this.onChange();
  }
  openRoom() {
    let best = null, min = 6;
    for (const r of this.rooms.values()) {
      if (!r.managed || r.state === "play") continue;
      const count = r.slots.filter(Boolean).length;
      if (count < min) {
        best = r;
        min = count;
      }
    }
    return best;
  }
  quickJoin(c, name = c.name) {
    if (c.host || c.room || this.assignment === "random" || this.waiting.has(c) || this.freeSeats <= this.waiting.size || this.nameError(name)) return false;
    if (this.league) {
      if (this.league.complete) return false;
      const { court, slot } = this.league.place(name);
      return this.rooms.get(court).take(c, slot, { name });
    }
    return this.openRoom()?.take(c, void 0, { name }) ?? false;
  }
  shuffle() {
    if (this.league || this.playing || this.held) return false;
    const list = [...this.waiting];
    for (let i = list.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    let balance = 0;
    for (const r of this.rooms.values()) if (r.managed) {
      r.slots.forEach((c, i) => {
        if (c) balance += i < 3 ? 1 : -1;
      });
    }
    for (const c of list) {
      const r = this.openRoom();
      if (!r || !r.take(c, void 0, { prefer: balance > 0 ? 1 : 0 })) return false;
      balance += r.slots.indexOf(c) < 3 ? 1 : -1;
      this.waiting.delete(c);
    }
    return true;
  }
  get playing() {
    for (const r of this.rooms.values()) if (r.state === "play") return true;
    return false;
  }
  startAll() {
    if (this.held || this.playing) return false;
    if (this.league) {
      const pending = [...this.rooms.values()].filter((r) => r.state === "lobby");
      if (!pending.some((r) => r.slots.some((c) => c && !c.off))) return false;
      for (const r of pending) r.start();
      return true;
    }
    for (const r of this.rooms.values()) if (r.slots.some((c) => c && !c.off)) r.start();
    return true;
  }
  hold(value) {
    if (typeof value !== "boolean" || value === this.held || value && !this.playing) return;
    this.held = value;
    for (const r of this.rooms.values()) r.setHeld(value);
  }
  stopAll() {
    this.held = false;
    for (const r of this.rooms.values()) {
      if (r.state === "play") {
        r.held = false;
        r.stop();
      } else r.setHeld(false);
    }
  }
  setOptions(opt) {
    if (this.league || this.playing || this.held) return false;
    for (const r of this.rooms.values()) if (r.managed) {
      r.opt = { ...opt };
      for (const c of r.slots) if (c) c.ready = false;
      if (r.state === "end") r.stop();
      else r.push();
    }
    return true;
  }
  rotate() {
    if (this.league || this.playing) return false;
    for (const r of this.rooms.values()) r.rotate();
    return true;
  }
  close(r) {
    if (this.league) return;
    this.rooms.delete(r.id);
    for (const c of r.members) {
      c.room = null;
      c.tok = c.priorSeat = null;
      c.previousRooms = null;
      c.confirmed = c.ready = false;
      c.send({ t: "closed", uid: r.uid });
    }
    r.members.clear();
    if (![...this.rooms.values()].some((room) => room.managed)) {
      this.classId = "";
      this.roster = [];
      this.assignment = "manual";
    }
    for (const c of [...this.waiting].slice(this.freeSeats)) {
      this.cancelWait(c);
      c.send({ t: "waiting", name: "" });
    }
    if (!this.rooms.size) {
      this.classroom = this.held = false;
      this.introRev++;
    } else if (!this.playing) this.hold(false);
    this.onChange();
  }
  reset() {
    if (this.intro || this.playing) return false;
    this.league = null;
    for (const r of this.rooms.values()) if (r.managed) this.close(r);
    this.classroom = false;
    this.hold(false);
    this.history = [];
    this.round = 0;
    this.onChange();
    return true;
  }
};

// src/tutorial.mjs
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
var tutorial = new URL("../tutorial.mp4", import.meta.url);
var readOnly = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
function byteRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!m || !m[1] && !m[2]) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}
function empty(res, status) {
  res.writeHead(status, { "Content-Length": 0 });
  res.end();
}
async function serveTutorial(req, res, file = tutorial) {
  let handle;
  try {
    handle = await open(file, readOnly);
    const stat = await handle.stat();
    if (res.destroyed) return;
    if (!stat.isFile() || !Number.isSafeInteger(stat.size)) return empty(res, 404);
    const { size } = stat;
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("Accept-Ranges", "bytes");
    const partial = req.headers.range !== void 0;
    const range = partial ? byteRange(req.headers.range, size) : { start: 0, end: size - 1 };
    if (!range) {
      res.setHeader("Content-Range", "bytes */" + size);
      return empty(res, 416);
    }
    const { start, end } = range;
    if (partial) res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
    res.writeHead(partial ? 206 : 200, { "Content-Length": end - start + 1 });
    if (req.method === "HEAD" || !size) return res.end();
    await pipeline(handle.createReadStream({ start, end }), res);
  } catch (error) {
    if (res.destroyed) return;
    if (res.headersSent) return res.destroy();
    empty(res, ["ENOENT", "ENOTDIR", "EISDIR", "EACCES", "ELOOP"].includes(error.code) ? 404 : 500);
  } finally {
    await handle?.close().catch(() => {
    });
  }
}

// src/campus-client.mjs
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { randomBytes as randomBytes2 } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIPv4 as isIPv42 } from "node:net";

// src/campus-network.mjs
import { BlockList, isIPv4 } from "node:net";
var PRIVATE = "10.0.0.0/8,172.16.0.0/12,192.168.0.0/16";
var loopback = (ip) => ip === "127.0.0.1" || ip === "::1";
var ipv4 = (ip) => ip?.replace(/^::ffff:/i, "");
function campusNetworks(networks = PRIVATE) {
  const ranges = new BlockList();
  for (const value of Array.isArray(networks) ? networks : networks.split(",")) {
    const m = value.trim().match(/^([.\d]+)\/(\d{1,2})$/);
    if (!m || !isIPv4(m[1]) || !+m[2] || +m[2] > 32) {
      throw Error("CAMPUS_NETWORKS 請填校內 IPv4 網段，用逗號分隔。例如 192.168.1.0/24,10.10.0.0/16");
    }
    ranges.addSubnet(m[1], +m[2]);
  }
  return (ip) => loopback(ip) || isIPv4(ip) && ranges.check(ip);
}
function campusHost(origin) {
  if (!origin) return "";
  const match = /^https?:\/\/([a-z\d.-]+)(?::([1-9]\d{0,4}))?\/?$/i.exec(origin);
  if (match && (!match[2] || +match[2] <= 65535) && match[1].split(".").every(
    (label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label)
  )) {
    const u = URL.canParse(origin) && new URL(origin);
    if (u && u.hostname === match[1].toLowerCase()) return u.host;
  }
  throw Error("CAMPUS_ORIGIN 請填校內入口的 HTTP 或 HTTPS 網址，不加路徑。例如 http://fly.school.edu.tw:8090");
}

// src/campus-protocol.mjs
import { createHmac, randomInt as randomInt2, timingSafeEqual } from "node:crypto";
function normalizePairKey(raw) {
  const s = typeof raw === "string" ? raw.replace(/[\s-]/g, "").toUpperCase() : "";
  return /^[A-HJ-NP-Z2-9]{20}$/.test(s) ? s : "";
}
function mac(key, m) {
  const body = JSON.stringify(["chuanhuan-campus/v1", m.session, m.seq, m.at, m.url, m.online]);
  return createHmac("sha256", key).update(body).digest();
}
function signPulse(key, { session, seq, at, url, online }) {
  const k = normalizePairKey(key);
  if (!k) throw new Error("配對碼格式有誤。");
  const m = { session, seq, at, url, online };
  return { ...m, signature: mac(k, m).toString("hex") };
}
function classroomProof(key, session, nonce) {
  if (typeof nonce !== "string" || !/^[a-f0-9]{32}$/.test(nonce)) return "";
  return createHmac("sha256", key).update(JSON.stringify(["chuanhuan-relay/v1", session, nonce])).digest("hex");
}

// src/campus-client.mjs
var notices = {
  unpaired: "尚未設定校內入口。下方可做一次配對。",
  pending: "正在確認校內入口…",
  ready: "校內入口已連線，學生可用固定書籤。",
  idle: "已配對，登入主控後自動上線。",
  invalid: "請填校內入口的完整網址和 20 字配對碼。",
  denied: "入口或本機不在允許的校內網段，請洽網管。",
  offline: "暫時連不到校內入口，請確認網址、網路和入口主機。",
  cert: "無法驗證校內憑證。請網管核對網域、憑證和信任設定。",
  file: "無法讀寫配對設定，請檢查使用者目錄的檔案權限。",
  401: "配對未通過。請核對配對碼及兩台電腦的時間。",
  403: "入口拒絕連線。請網管確認校內網址、網段和網卡。",
  409: "另一台老師電腦正在使用這個入口，請等它下線。",
  429: "入口忙碌中，請稍候再試。"
};
function normalize(origin, raw) {
  const key = normalizePairKey(raw);
  if (typeof origin !== "string" || origin.length > 280 || !key) return null;
  const s = origin.trim().replace(/\/student\/?$/, "");
  try {
    if (!campusHost(s)) return null;
    return { origin: new URL(s).origin, key };
  } catch {
    return null;
  }
}
function load(file) {
  if (!file || !fs.existsSync(file)) return null;
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size > 1024 || process.platform !== "win32" && info.mode & 63) throw Error();
  const { origin, key } = JSON.parse(fs.readFileSync(file, "utf8"));
  const pair = normalize(origin, key);
  if (!pair) throw Error();
  return pair;
}
function save(file, pair) {
  if (!file) return;
  if (!pair) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 448 });
  const tmp = file + "." + randomBytes2(8).toString("hex");
  fs.writeFileSync(tmp, JSON.stringify(pair) + "\n", { flag: "wx", mode: 384 });
  try {
    fs.renameSync(tmp, file);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}
async function post(pair, payload, allowed, local2, port, signal) {
  const hub = new URL(pair.origin);
  const address = isIPv42(hub.hostname) ? hub.hostname : (await lookup(hub.hostname, { family: 4 })).address;
  signal.throwIfAborted();
  if (!allowed(address) || local2 !== loopback(address)) return { status: "denied" };
  const secure = hub.protocol === "https:";
  if (loopback(address) && +(hub.port || (secure ? 443 : 80)) === port) return { status: "invalid" };
  return new Promise((resolve) => {
    const req = (secure ? https : http).request(pair.origin + "/api/pulse", {
      method: "POST",
      signal,
      agent: false,
      family: 4,
      lookup(host, opts, cb) {
        cb(null, address, 4);
      },
      headers: { "Content-Type": "application/json" }
    });
    const finish = (status, url) => {
      clearTimeout(limit);
      resolve({ status, url, address });
    };
    const limit = setTimeout(() => req.destroy(), 3e3);
    req.on("error", (error) => finish(/CERT|ISSUER|SELF_SIGNED|TLS|UNABLE_TO_VERIFY_LEAF_SIGNATURE/.test(error.code || "") ? "cert" : "offline"));
    req.on("socket", (socket) => {
      const send = () => {
        const it = socket.localAddress;
        if (!allowed(it) || !isIPv42(it)) {
          finish("denied");
          req.destroy();
          return;
        }
        const url = "http://" + it + (port === 80 ? "" : ":" + port) + "/student";
        const signed = signPulse(pair.key, { ...payload, at: Date.now(), url });
        req.on("response", (res) => {
          let response = "";
          res.setEncoding("utf8");
          res.on("error", () => finish("offline"));
          res.on("data", (piece) => {
            response += piece;
            if (response.length > 1024) {
              finish("offline");
              req.destroy();
            }
          });
          res.on("end", () => {
            if (res.statusCode !== 200) return finish(notices[res.statusCode] ? String(res.statusCode) : "offline");
            try {
              if (JSON.parse(response).ok === true) return finish("ready", url);
            } catch {
            }
            finish("offline");
          });
        });
        req.end(JSON.stringify(signed));
      };
      socket.once(secure ? "secureConnect" : "connect", send);
    });
  });
}
function createCampusClient({ file, networks, details, notify, everyMs = 4e3, transport = post }) {
  const allowed = campusNetworks(networks);
  let pair, candidate, state = "unpaired", online = false, closed = false;
  let error = "", busy = false, reply = null, refresh = false, seq = 0, job, badge;
  const session = randomBytes2(16).toString("hex");
  try {
    pair = load(file);
    if (pair) state = "idle";
  } catch {
    state = "file";
  }
  function info() {
    return {
      origin: pair ? pair.origin + "/" : "",
      ready: state === "ready" && online,
      persistent: !!file,
      state,
      note: notices[state],
      error: notices[error] || "",
      busy
    };
  }
  function publish() {
    const next = JSON.stringify(info());
    if (badge !== next) {
      badge = next;
      notify();
    }
  }
  async function pulse(p, active) {
    const { local: local2, port } = details();
    if (!port) return { status: "offline" };
    const controller = new AbortController();
    let limit;
    try {
      return await Promise.race([
        transport(p, { session, seq: ++seq, online: active }, allowed, local2, port, controller.signal),
        new Promise((resolve) => {
          limit = setTimeout(() => {
            controller.abort();
            resolve({ status: "offline" });
          }, 3800);
        })
      ]);
    } catch {
      return { status: "offline" };
    } finally {
      clearTimeout(limit);
    }
  }
  function update() {
    if (closed || !pair) return;
    if (job) {
      refresh = true;
      return;
    }
    if (state === "idle" && !online) return;
    const was = online;
    if (was && state === "idle") {
      state = "pending";
      publish();
    }
    job = pulse(pair, was).then((result) => {
      if (closed || busy) return;
      if (!online && was) {
        refresh = true;
        return;
      }
      if (!online) {
        state = "idle";
        reply = null;
      } else if (was) {
        state = result.status;
        if (state === "ready") reply = result;
      }
      publish();
    }).finally(() => {
      job = null;
      if (refresh && !busy) {
        refresh = false;
        update();
      }
    });
  }
  const tick = setInterval(() => {
    if (!busy && online) update();
  }, everyMs);
  tick.unref();
  async function configure(origin, key, remove = false) {
    if (busy || closed) return;
    const next = remove ? null : normalize(origin, key);
    if (!remove && !next) {
      error = "invalid";
      publish();
      return;
    }
    busy = true;
    error = "";
    publish();
    try {
      await job;
      if (!online || closed) return;
      candidate = next;
      const validation = next ? await pulse(next, true) : null;
      if (next && validation.status !== "ready") {
        if (validation.status === "offline" && !pair && !closed) await pulse(next, false);
        error = validation.status;
        return;
      }
      if (closed || !online) {
        if (next) await pulse(next, false);
        return;
      }
      try {
        save(file, next);
      } catch {
        if (next && next.origin !== pair?.origin) await pulse(next, false);
        error = "file";
        return;
      }
      const prior = pair;
      pair = next;
      reply = validation;
      state = pair ? "ready" : "unpaired";
      if (prior && prior.origin !== pair?.origin) {
        await pulse(prior, false);
        if (pair) refresh = true;
      }
    } finally {
      candidate = null;
      busy = false;
      publish();
      if (refresh || !online) {
        refresh = false;
        update();
      }
    }
  }
  return {
    info,
    configure,
    active(value) {
      if (online === value || closed) return;
      online = value;
      if (busy) refresh = true;
      else update();
    },
    refresh() {
      if (!busy && online) update();
    },
    proof(nonce, peer) {
      return online && !closed && pair && reply?.address === peer ? classroomProof(pair.key, session, nonce) : "";
    },
    async close() {
      closed = true;
      clearInterval(tick);
      const stop = [];
      if (pair && state !== "idle") stop.push(pulse(pair, false));
      if (candidate && (candidate.origin !== pair?.origin || candidate.key !== pair?.key)) stop.push(pulse(candidate, false));
      await Promise.all(stop);
    }
  };
}

// src/server.mjs
var MAX_CLIENTS = 160;
var INPUT_LIMIT = 150;
var CONTROL_LIMIT = 12;
var LEAGUE_LOCKED = /* @__PURE__ */ new Set([
  "create",
  "addNames",
  "wait",
  "join",
  "shuffle",
  "opt",
  "classOpt",
  "slot",
  "rotate",
  "close",
  "start",
  "stop",
  "demo"
]);
var LEAGUE_ACTIONS = /* @__PURE__ */ new Set(["leagueNext", "startall", "stopall", "hold", "resetClass"]);
var INTRO_ALLOWED = /* @__PURE__ */ new Set(["campusPair", "campusForget", "name", "leave", "cancelWait", "i", "neutral", "confirmSeat"]);
var ips = (interfaces, allowed) => {
  const out = [];
  for (const [name, list] of Object.entries(interfaces())) for (const addr of list || []) {
    if (addr.family === "IPv4" && !addr.internal && allowed(addr.address)) {
      const virtual = /vethernet|wsl|virtual|vmware|docker|tailscale|zerotier|vpn|tap|tun|loopback/i.test(name);
      out.push([Number(virtual), addr.address]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
};
var local = (req) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
var str = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, n) : "";
var pick = (v, ok, d) => ok.includes(v) ? v : d;
function cleanRoster(raw) {
  if (!Array.isArray(raw) || raw.length > MAX_ROSTER) return null;
  const names = raw.map((v) => str(v, 11));
  if (names.some((n) => !n || n.length > 10) || new Set(names).size !== names.length) return null;
  return names;
}
function cleanOpt(o, teacher = false) {
  const sets = pick(o?.sets, [1, 3], 1);
  return {
    mode: pick(o?.mode, ROOM_MODES, DEFAULTS.mode),
    minutes: pick(o?.minutes, [1, 2, 3, 5], DEFAULTS.minutes),
    sets,
    ...teacher && sets === 1 && o?.timed === true ? { timed: true } : {},
    ...o?.court === "small" ? { court: "small" } : {},
    goal: pick(o?.goal, ["easy", "std"], "easy"),
    ai: pick(o?.ai, [0, 1, 2], 1)
  };
}
function createClassroom(options = {}) {
  const { keepMs = 25e3, idleMs = 5e3 } = options;
  function page(name, supplied) {
    if (supplied != null) return supplied;
    const file = new URL(name, import.meta.url);
    if (options.html != null && !fs2.existsSync(file)) return options.html;
    return fs2.readFileSync(file);
  }
  const html = page("./game.html", options.html);
  const movies = /* @__PURE__ */ new Map([
    ["/tutorial.mp4", options.tutorialFile],
    ["/first-flight.mp4", options.firstFlightFile ?? new URL("../第一堂試飛.mp4", import.meta.url)],
    ["/student.mp4", options.studentFile ?? new URL("../學生操作.mp4", import.meta.url)],
    ["/join.mp4", options.joinFile ?? new URL("../報到操作.mp4", import.meta.url)],
    ["/intro.mp4", options.introFile ?? new URL("../第一堂主控.mp4", import.meta.url)],
    ["/advanced.mp4", options.advancedFile ?? new URL("../進階油門與旗號.mp4", import.meta.url)],
    ["/league.mp4", options.leagueFile ?? new URL("../班級單循環.mp4", import.meta.url)]
  ]);
  const pages = /* @__PURE__ */ new Map([
    ["/", html],
    ["/student", html],
    ["/host", html],
    ["/teacher", page("./teacher.html", options.teacherHtml)],
    ["/controls", page("./controls.html", options.controlsHtml)],
    ["/scoreboard", page("./scoreboard.html", options.boardHtml)]
  ]);
  const clients = /* @__PURE__ */ new Set();
  const code = randomBytes3(5).toString("hex").toUpperCase();
  const interfaces = options.networkInterfaces ?? os.networkInterfaces;
  const allowed = campusNetworks(options.networks);
  let addresses = ips(interfaces, allowed);
  const hostname = os.hostname().toLowerCase();
  const hosts = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", hostname, hostname + ".local"]);
  let dirty = false, notifyAll = false;
  const lobby = () => {
    dirty = true;
  };
  const teacherOnline = () => [...clients].some((c) => c.hello && c.host && c.local && c.ws.readyState === 1);
  const school = new Classroom(lobby, teacherOnline);
  const rooms = school.rooms;
  const port = () => srv.address().port;
  const suffix = () => port() === 80 ? "" : ":" + port();
  const urls = () => (srv.address().address === "127.0.0.1" ? ["127.0.0.1"] : addresses).map((ip) => "http://" + ip + suffix());
  const validHost = (req) => {
    const host = req.headers.host?.toLowerCase();
    if (!host || !allowed(ipv4(req.socket.remoteAddress))) return false;
    const name = host.split(":")[0];
    if (!hosts.has(name) && !addresses.includes(name) || host !== name + suffix()) return false;
    return !["localhost", "127.0.0.1"].includes(name) || local(req);
  };
  const srv = http2.createServer((req, res) => {
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const route = req.url.split("?")[0];
    if (!validHost(req) || route === "/host" && !local(req)) {
      res.writeHead(403);
      return res.end("請在執行伺服器的電腦使用老師網址。");
    }
    if (req.method === "GET" || req.method === "HEAD") {
      if (pages.has(route)) return res.end(pages.get(route));
      if (movies.has(route)) return serveTutorial(req, res, movies.get(route));
      if (route === "/teacher-online.svg") {
        if (!teacherOnline()) {
          res.writeHead(404);
          return res.end();
        }
        res.setHeader("Content-Type", "image/svg+xml");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
      }
      if (route === "/api/scoreboard") {
        if (req.headers.origin && req.headers.origin !== "http://" + req.headers.host.toLowerCase()) {
          res.writeHead(403);
          return res.end();
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        const { origin: campusUrl, ready: campusReady } = campus.info();
        return res.end(JSON.stringify({ ...school.scoreboard(urls()), ...campusUrl && { campusUrl, campusReady } }));
      }
    }
    res.writeHead(404);
    res.end();
  });
  function publishCampus() {
    const message = { t: "campus", urls: urls(), campus: campus.info() };
    for (const c of clients) if (c.hello && c.host) c.send(message);
  }
  const campus = createCampusClient({
    file: options.campusFile,
    networks: options.networks,
    everyMs: options.campusEveryMs,
    details: () => ({ local: srv.address()?.address === "127.0.0.1", port: srv.address()?.port }),
    notify: () => {
      if (srv.listening) publishCampus();
    }
  });
  function refreshNetworks() {
    const current = ips(interfaces, allowed);
    if (current.join() === addresses.join()) return;
    addresses = current;
    if (srv.listening) {
      publishCampus();
      campus.refresh();
    }
  }
  const wss = new import_websocket_server.default({
    server: srv,
    maxPayload: 4096,
    perMessageDeflate: false,
    verifyClient: ({ req, origin }) => {
      if (clients.size >= MAX_CLIENTS || !validHost(req) || origin !== "http://" + req.headers.host.toLowerCase()) return false;
      if (req.url === "/") return true;
      if (req.url !== "/campus") return false;
      req.campusProof = campus.proof(req.headers["x-class-request"], ipv4(req.socket.remoteAddress));
      return !!req.campusProof;
    }
  });
  wss.on("headers", (headers, req) => {
    if (req.campusProof) headers.push("X-Class-Proof: " + req.campusProof);
  });
  function hello(c, m) {
    if (m.host === true && (!c.local || m.code !== code)) {
      c.send({ t: "denied" });
      c.ws.close(1008);
      return;
    }
    c.host = m.host === true;
    if (c.host) notifyAll = true;
    c.name = str(m.name, school.roster.length ? 11 : 10) || "飛手";
    c.hello = true;
    const resume = m.resume;
    let r = rooms.get(resume?.id);
    let status = resume ? "lost" : "fresh", seat = -1;
    if (resume?.watch === true) {
      if (r && r.uid === resume.uid && r.state !== "lobby" && !resume.leave) status = "watch";
    } else if (!c.host && typeof resume?.seat === "string") {
      const candidates = school.league ? rooms.values() : r ? [r] : [];
      for (const room of candidates) {
        seat = room.ticketSeat(resume);
        if (seat < 0) continue;
        r = room;
        const previous = room.slots[seat];
        if (!previous.off) status = "busy";
        else if (performance.now() - previous.off < keepMs) {
          if (resume.leave) {
            room.detach(previous);
            status = "left";
          } else status = "seat";
        }
        break;
      }
    }
    c.send({
      t: "hi",
      host: c.host,
      status,
      ...school.lobby(),
      urls: c.host ? urls() : [],
      campus: c.host ? campus.info() : void 0
    });
    if (c.host) campus.active(true);
    if (status === "seat") {
      c.priorSeat = resume.seat;
      r.restore(c, seat);
    }
    if (status === "watch") r.watch(c);
    lobby();
  }
  function reportWaiting(c) {
    c.send({ t: "waiting", name: school.waiting.has(c) ? c.name : "" });
  }
  function changeIntro(value, from, rev) {
    if (!school.setIntro(value, from, rev)) return false;
    notifyAll = true;
    broadcastRooms();
    return true;
  }
  function handle(c, m) {
    if (!c.hello) return m.t === "hello" ? hello(c, m) : void 0;
    const r = c.room;
    const boss = c.local && c.host;
    const target = boss ? rooms.get(m.id) : r;
    const manage = target && (boss || !target.managed && target.owner() === c);
    const msg = (message) => c.send({ t: "msg", m: message });
    if (m.classId !== void 0 && m.classId !== school.classId && (boss || ["wait", "quickjoin", "join"].includes(m.t))) {
      if (m.t === "wait") reportWaiting(c);
      return msg(boss ? "班級已經變動，這次操作已取消。請確認畫面後再試。" : "班級已經變動，請重新確認姓名和場地。");
    }
    if (boss && m.scope !== void 0 && m.scope !== actionScope(rooms.values(), m.t, m.id)) {
      return msg("場次已經變動，這次操作已取消。請確認畫面後再試。");
    }
    if (m.t === "intro") {
      if (!boss) return msg("只有老師主控可以切換第一堂課。");
      if (rooms.size) return msg("請先關閉所有場地，再使用第一堂課。");
      if (!changeIntro(m.value, m.from, m.introRev)) return msg("第一堂課狀態已變動或指令無效，請確認畫面後再試。");
      return;
    }
    if (school.intro && !INTRO_ALLOWED.has(m.t)) {
      if (m.t === "wait") reportWaiting(c);
      return msg(boss ? "請先結束第一堂課，再進行比賽操作。" : "第一堂課進行中，請跟著老師的指示。");
    }
    if ((m.t === "create" || m.t === "prepare") && m.introRev !== void 0 && m.introRev !== school.introRev) {
      return msg("第一堂課狀態已變動，請確認畫面後再開場。");
    }
    if (school.league) {
      if (boss && LEAGUE_ACTIONS.has(m.t) && (m.classId !== school.classId || m.round !== school.league.round)) {
        return msg("班級或輪次已經變動，請確認目前的輪次再操作。");
      }
      if (LEAGUE_LOCKED.has(m.t) || m.t === "startall" && m.demo === true) {
        if (m.t === "wait") reportWaiting(c);
        return msg(boss ? "單循環賽使用固定賽程，請使用全班操作。" : "單循環賽請選自己的座號，按「加入固定隊」，不能自選場地或換位。");
      }
      if (m.t === "quickjoin" && m.classId !== school.classId) return msg("班級已經變動，請重新確認座號。");
    }
    if (school.waiting.has(c) && ["join", "quickjoin", "create", "watch"].includes(m.t)) {
      return msg("請先取消排隊，再加入其他場地或觀戰。");
    }
    if (boss && school.waiting.size && (m.t === "startall" || m.t === "start")) {
      return msg("還有同學正在等候分隊，請先分配座位。");
    }
    switch (m.t) {
      case "campusPair":
        if (boss) void campus.configure(m.origin, m.key);
        return;
      case "campusForget":
        if (boss) void campus.configure(null, null, true);
        return;
      case "confirmSeat":
        if (r && c.tok && m.seat === c.tok) {
          c.confirmed = true;
          c.priorSeat = null;
        }
        return;
      case "name":
        if (!r && !school.waiting.has(c)) c.name = str(m.name, school.roster.length ? 11 : 10) || "飛手";
        return;
      case "i":
      case "neutral":
        return r?.input(c, m);
      case "prepare": {
        if (!boss) return;
        if (rooms.size) return msg("請先關閉現有房間，再建立班級。");
        const roster = cleanRoster(m.roster === void 0 ? [] : m.roster);
        if (!roster) return msg("名單最多 72 名，每個姓名限 1 至 10 字，不能重複。");
        if (m.assignment !== void 0 && !["manual", "random", "league"].includes(m.assignment)) return msg("請選擇手動、隨機分隊或單循環賽。");
        if (m.assignment === "league" && (roster.length < 4 || m.count !== Math.ceil(roster.length / 6))) {
          return msg("單循環賽需要 4 至 72 位同學，每 6 人開一場，不足 6 人也開一場。");
        }
        if (!school.prepare(m.count, cleanOpt(m.opt, boss), roster, m.assignment)) return msg("請選擇 1 到 " + MAX_ROOMS + " 個場地。");
        return;
      }
      case "addNames": {
        if (!boss) return;
        const names = cleanRoster(m.roster);
        if (!names || !school.addNames(names)) return msg("請在有名單的班級補上未使用的姓名，每名限 1 至 10 字，共最多 72 名。");
        notifyAll = true;
        return;
      }
      case "wait":
      case "cancelWait": {
        let error;
        if (m.t === "wait") error = school.wait(c, str(m.name, 11));
        else school.cancelWait(c);
        reportWaiting(c);
        if (error) msg(error);
        return;
      }
      case "shuffle":
        if (boss && !school.shuffle()) msg("請等所有比賽結束並解除集合，再分配座位。");
        return;
      case "create": {
        if (r) return;
        if (!boss && school.classroom) return msg("現在由老師分場，請加入老師的房間。");
        const n = school.create(str(m.name, 14), cleanOpt(m.opt, boss), boss);
        if (!n) return msg("最多同時開 " + MAX_ROOMS + " 個房間。");
        if (!boss) n.take(c, Number.isInteger(m.slot) && m.slot >= 0 && m.slot < 6 ? m.slot : 0);
        return;
      }
      case "quickjoin":
      case "join": {
        if (r || boss) return;
        if (school.assignment === "random") return msg("老師將隨機分隊，請先排隊。");
        const name = m.name === void 0 ? c.name : str(m.name, school.roster.length ? 11 : 10);
        const error = school.nameError(name);
        if (error) return msg(error);
        if (m.t === "quickjoin") {
          if (school.league?.complete) return msg("單循環賽已全部結束，請看積分表。");
          if (school.league && rooms.get(school.league.place(name).court).state === "play") {
            return msg("你的隊伍正在比賽，請先觀戰，等這一場結束再加入。");
          }
          if (!school.quickJoin(c, name)) msg("目前沒有可加入的老師場地，請等老師開場或先觀戰。");
          return;
        }
        const n = rooms.get(m.id);
        if (!n) return msg("這個房間已經關閉了。");
        if (n.state === "play") return msg("比賽已經開始，請先觀戰。");
        if (n.managed && school.freeSeats <= school.waiting.size) return msg("已沒有空位，請等老師加開場地。");
        if (!n.take(c, m.slot, { name })) msg("座位已有人，請換一個空位。");
        return;
      }
      case "slot":
        if (r?.assignment === "random") return msg("老師已經隨機分隊，請留在原座位。");
        if (r && r.slots.includes(c) && Number.isInteger(m.slot)) r.take(c, m.slot);
        return;
      case "ready":
        return r?.setReady(c, m.value);
      case "watch":
        if (!rooms.get(m.id)?.watch(c)) msg("目前無法觀戰，請等比賽開始。");
        return;
      case "leave":
        if (r && m.uid === r.uid) {
          r.detach(c);
          c.tok = null;
          lobby();
        }
        if (typeof m.uid === "string") c.send({ t: "left", uid: m.uid });
        if (r?.match && c.previousRooms?.has(m.uid) && r.slots.includes(c)) {
          r.notify(c);
          if (r.state !== "lobby") r.enterGame(c);
        }
        return;
      case "classOpt":
        if (boss && !school.setOptions(cleanOpt(m.opt, boss))) msg("請等所有場次結束再修改賽制。");
        return;
      case "opt":
        if (manage && target.state !== "play") {
          target.opt = cleanOpt(m.opt, boss);
          target.push();
        }
        return;
      case "start":
        if (m.demo === true && (!boss || school.playing || [...rooms.values()].some((room) => room.slots.some(Boolean)))) {
          return msg("已有人入座或比賽正在進行，這次 AI 示範已取消。");
        }
        if (manage && school.held) return msg("集合中，請等老師按繼續。");
        if (manage) target.start();
        return;
      case "startall":
        if (boss && !school.startAll()) {
          if (school.league?.finished) return msg("這一輪已完賽，不能重複計分。");
          if (school.league && !school.playing && !school.held) return msg("請先讓至少一位同學加入還沒完賽的場地。");
          msg("請先解除集合並等各場比賽結束。");
        }
        return;
      case "leagueNext":
        if (boss && !school.leagueNext(m.round)) return msg(school.league?.complete ? "單循環賽已全部結束。" : "請等本輪所有場地完賽再換到下一輪。");
        if (boss) notifyAll = true;
        return;
      case "stop":
        if (manage) {
          target.stop();
          if (!school.playing) school.hold(false);
        }
        return;
      case "stopall":
        if (boss) school.stopAll();
        return;
      case "hold":
        if (boss) school.hold(m.value);
        return;
      case "rotate":
        if (boss && !school.rotate()) msg("請先等各場比賽結束，再輪換前鋒。");
        return;
      case "resetClass":
        if (boss && !school.reset()) msg("請先等各場比賽結束或停止比賽，再結束班級。");
        return;
      case "close":
        if (boss && target) school.close(target);
        return;
    }
  }
  wss.on("connection", (ws, req) => {
    const c = {
      ws,
      name: "飛手",
      room: null,
      local: !req.campusProof && local(req),
      alive: true,
      since: performance.now(),
      inputs: 0,
      controls: 0,
      send(data, replaceable = false) {
        if (ws.readyState !== 1) return;
        if (ws.bufferedAmount > 512e3) return ws.terminate();
        if (replaceable && ws.bufferedAmount > 128e3) return;
        ws.send(typeof data === "string" ? data : JSON.stringify(data));
      }
    };
    clients.add(c);
    const deadline = setTimeout(() => {
      if (!c.hello) ws.terminate();
    }, 8e3);
    ws.on("pong", () => {
      c.alive = true;
    });
    ws.on("error", () => ws.terminate());
    ws.on("message", (data, binary) => {
      if (ws.readyState !== 1) return;
      const now = performance.now();
      if (now - c.since >= 1e3) {
        c.since = now;
        c.inputs = c.controls = 0;
      }
      if (++c.inputs > INPUT_LIMIT) return ws.close(1008);
      if (binary) return;
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        return;
      }
      if (!m || typeof m.t !== "string" || Array.isArray(m)) return;
      if (m.t !== "i" && m.t !== "neutral" && m.t !== "leave" && ++c.controls > CONTROL_LIMIT) {
        return ws.close(1008);
      }
      try {
        handle(c, m);
      } catch (e) {
        console.error("訊息處理失敗", e.message);
      }
    });
    ws.on("close", () => {
      clearTimeout(deadline);
      clients.delete(c);
      if (c.host) {
        notifyAll = true;
        const online = teacherOnline();
        if (!online && school.intro) changeIntro("", school.intro, school.introRev);
        campus.active(online);
      }
      school.cancelWait(c);
      c.room?.detach(c, !!(c.confirmed || c.priorSeat));
      lobby();
    });
  });
  const timers = [];
  const every = (ms, f) => timers.push(setInterval(f, ms));
  let last = performance.now(), acc = 0;
  every(4, () => {
    const now = performance.now();
    acc = Math.min(acc + (now - last) / 1e3, 0.1);
    last = now;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      for (const r of rooms.values()) r.step(now);
    }
  });
  function broadcastRooms() {
    if (!dirty) return;
    dirty = false;
    const msg = JSON.stringify({
      t: "rooms",
      ...school.lobby(),
      l: Array.from(rooms.values(), (r) => r.info()),
      n: [...clients].filter((c) => c.hello && !c.host).length
    });
    for (const c of clients) if (c.hello && (notifyAll || !c.room || c.host)) c.send(msg);
    notifyAll = false;
  }
  every(200, broadcastRooms);
  every(500, () => {
    const now = performance.now();
    for (const r of rooms.values()) {
      for (const c of r.slots) if (c?.off && now - c.off >= keepMs) r.detach(c, false, now);
      if (!r.managed && r.idle != null && now - r.idle > idleMs) school.close(r);
    }
  });
  every(options.networkEveryMs || 2e3, refreshNetworks);
  every(8e3, () => {
    for (const c of clients) {
      if (!c.alive) c.ws.terminate();
      else if (c.ws.readyState === 1) {
        c.alive = false;
        c.ws.ping();
      }
    }
  });
  async function close() {
    for (const timer of timers) clearInterval(timer);
    const stopping = campus.close();
    for (const c of clients) c.ws.terminate();
    wss.close();
    await Promise.all([stopping, new Promise((resolve) => srv.close(resolve))]);
  }
  return { srv, close, code, get addresses() {
    return [...addresses];
  } };
}
if (process.argv[1] && path2.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("PORT 必須是 1 到 65535 的整數");
  const host = process.argv.includes("--local") ? "127.0.0.1" : "0.0.0.0";
  const campusFile = process.env.CAMPUS_PAIR_FILE || (host === "127.0.0.1" ? null : path2.join(os.homedir(), ".chuanhuan", "teacher-campus.json"));
  const classroom = createClassroom({ campusFile, networks: process.env.CAMPUS_NETWORKS });
  const shut = () => {
    void classroom.close();
  };
  process.once("SIGINT", shut);
  process.once("SIGTERM", shut);
  classroom.srv.on("error", (e) => {
    console.error(e.code === "EADDRINUSE" ? "連接埠 " + port + " 已經被占用，請先關掉另一個伺服器。" : e.message);
    process.exit(1);
  });
  classroom.srv.listen(port, host, () => {
    console.log("\n穿環！無人機足球　教室伺服器已啟動\n");
    const urls = host === "127.0.0.1" ? [host] : classroom.addresses;
    console.log("固定入口已配對時，學生照常開啟校內書籤。以下為備用直連網址");
    if (!urls.length) console.log("找不到區網位址，請檢查網路。");
    for (const ip of urls) console.log("    http://" + ip + ":" + port + "/student");
    const teacher = "http://localhost:" + port + "/host";
    console.log("\n教師研習教材　http://localhost:" + port + "/teacher");
    console.log("投影記分板　http://localhost:" + port + "/scoreboard");
    console.log("\n老師主控台　" + teacher + "\n本機老師控制碼　" + classroom.code);
    console.log("請只投影記分板。不要投影老師主控台或此視窗，也不要將控制碼交給學生。");
    console.log("上課時請讓此視窗保持開啟，關閉即停止。\n");
    if (process.argv.includes("--open") && process.platform === "win32") execFile("explorer.exe", [teacher]);
  });
}
export {
  cleanOpt,
  createClassroom
};
