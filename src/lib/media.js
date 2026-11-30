'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('../config/env');
const { safeResolveWithin } = require('./security');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.vtt': 'text/vtt; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const ALLOWED_UPLOAD_EXTS = new Set(['.mp4', '.webm', '.m3u8', '.vtt', '.jpg', '.jpeg', '.png', '.webp', '.svg']);
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || 'application/octet-stream';
}

function streamFileWithRanges(req, res, absolutePath, extraHeaders = {}) {
  if (!fs.existsSync(absolutePath)) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Media file not found.' }));
    return;
  }

  const stat = fs.statSync(absolutePath);
  if (!stat.isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }

  const total = stat.size;
  const contentType = getMimeType(absolutePath);
  const range = req.headers.range;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (start > end || start >= total) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
      ...extraHeaders,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(absolutePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': total,
    'Content-Type': contentType,
    ...extraHeaders,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(absolutePath).pipe(res);
}

function parseMultipartBody(req, maxBytes = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
    if (!boundaryMatch) {
      return reject(new Error('Expected multipart/form-data boundary.'));
    }
    const boundary = boundaryMatch[1] || boundaryMatch[2];
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        req.destroy();
        reject(new Error(`Upload exceeds max size of ${Math.round(maxBytes / (1024 * 1024))}MB.`));
        return;
      }
      chunks.push(chunk);
    });

    req.on('error', reject);
    req.on('end', () => {
      try {
        const buffer = Buffer.concat(chunks);
        const delimiter = Buffer.from(`--${boundary}`);
        const fields = {};
        const files = [];
        let start = buffer.indexOf(delimiter);

        while (start !== -1) {
          const next = buffer.indexOf(delimiter, start + delimiter.length);
          if (next === -1) break;
          let part = buffer.subarray(start + delimiter.length, next);
          if (part.subarray(0, 2).equals(Buffer.from('\r\n'))) {
            part = part.subarray(2);
          }
          if (part.subarray(part.length - 2).equals(Buffer.from('\r\n'))) {
            part = part.subarray(0, part.length - 2);
          }
          const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
          if (headerEnd !== -1) {
            const rawHeader = part.subarray(0, headerEnd).toString('utf8');
            const body = part.subarray(headerEnd + 4);
            const nameMatch = /name="([^"]+)"/i.exec(rawHeader);
            const filenameMatch = /filename="([^"]*)"/i.exec(rawHeader);
            const typeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(rawHeader);

            if (nameMatch) {
              const fieldName = nameMatch[1];
              if (filenameMatch && filenameMatch[1]) {
                files.push({
                  fieldName,
                  originalName: path.basename(filenameMatch[1]),
                  contentType: (typeMatch ? typeMatch[1].trim() : 'application/octet-stream'),
                  buffer: body,
                });
              } else {
                fields[fieldName] = body.toString('utf8');
              }
            }
          }
          start = next;
        }
        resolve({ fields, files });
      } catch (err) {
        reject(err);
      }
    });
  });
}

function saveUploadedFileLocal(file, category = 'general') {
  const ext = path.extname(file.originalName || '').toLowerCase();
  if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
    throw new Error(`Unsupported file extension: ${ext || '(none)'}. Allowed: ${[...ALLOWED_UPLOAD_EXTS].join(', ')}`);
  }
  const safeCat = String(category || 'general').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'general';
  const targetDir = safeResolveWithin(config.uploadDir, safeCat);
  if (!targetDir) throw new Error('Invalid upload category.');
  fs.mkdirSync(targetDir, { recursive: true });
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const destPath = path.join(targetDir, uniqueName);
  fs.writeFileSync(destPath, file.buffer);
  return {
    relativePath: `${safeCat}/${uniqueName}`,
    url: `/api/uploads/${safeCat}/${uniqueName}`,
    size: file.buffer.length,
    contentType: getMimeType(destPath),
  };
}

function resolveUploadedFilePath(relativeUrlPath) {
  const cleaned = String(relativeUrlPath || '').replace(/^\/api\/uploads\//, '').replace(/^\/+/, '');
  return safeResolveWithin(config.uploadDir, cleaned);
}

module.exports = {
  getMimeType,
  streamFileWithRanges,
  parseMultipartBody,
  saveUploadedFileLocal,
  resolveUploadedFilePath,
};
