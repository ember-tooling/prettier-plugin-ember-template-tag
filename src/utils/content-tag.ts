/* eslint-disable unicorn/prefer-export-from */
import {
  type Parsed as ContentTag,
  Preprocessor,
  type PreprocessorOptions,
  type Range,
} from 'content-tag';

const BufferMap = new Map<string, Buffer>();

/**
 * Returns the string as a UTF-8 buffer, cached so repeated calls with the same
 * string reuse one buffer.
 */
export function getBuffer(string_: string): Buffer {
  let buffer = BufferMap.get(string_);

  if (!buffer) {
    buffer = Buffer.from(string_);
    BufferMap.set(string_, buffer);
  }

  return buffer;
}

/** Finds the `<template>` tags in a file with content-tag's preprocessor. */
export function parse(
  file: string,
  options?: PreprocessorOptions,
): ContentTag[] {
  const preprocessor = new Preprocessor();

  return preprocessor.parse(file, options);
}

/**
 * Slices the string by UTF-8 byte offsets, which content-tag uses for its
 * ranges, instead of by character index.
 */
export function sliceByteRange(
  string_: string,
  indexStart: number,
  indexEnd?: number,
): string {
  const buffer = getBuffer(string_);

  return buffer.slice(indexStart, indexEnd).toString();
}

export type { ContentTag, Range };
