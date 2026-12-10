import { type AstPath, doc as AST, type Printer } from 'prettier';
import { printers as prettierPrinters } from 'prettier/plugins/estree';

import type { PluginOptions } from './options.js';
import {
  doesDocMatchString,
  fixPreviousPrint,
  isPrettierIgnored,
  printRawText,
  printTemplateContent,
  printTemplateTag,
  saveCurrentPrintOnSiblingNode,
  trimPrinted,
} from './printers/index.js';
import { isGlimmerTemplate, isGlimmerTemplateParent } from './types/glimmer.js';
import { assert } from './utils/assert.js';
import { type NodeType, PRINTER_NAME } from './utils/index.js';

const printer = prettierPrinters['estree'] as Printer<NodeType>;

/**
 * Formats the contents of each `<template>` tag with Prettier's glimmer parser.
 * Templates marked with `prettier-ignore`, and templates that fail to format,
 * are printed unchanged. Adds `export default` to top-level templates when
 * `templateExportDefault` is set. Saves the result on the next statement so
 * `print` can add a semicolon after the template if needed.
 */
function embed(path: AstPath<NodeType>, options: PluginOptions<NodeType>) {
  const { node } = path;

  return async (
    textToDoc: (
      text: string,
      options: PluginOptions<NodeType>,
    ) => Promise<AST.builders.Doc>,
  ) => {
    if (node && isGlimmerTemplate(node)) {
      if (isPrettierIgnored(path)) {
        return printRawText(path, options);
      }

      try {
        const content = await printTemplateContent(
          node.extra.template.contents,
          textToDoc,
          options,
        );

        const printed = printTemplateTag(content);

        if (options.templateExportDefault && path.parent?.type === 'Program') {
          printed.unshift('export ', 'default ');
        }

        saveCurrentPrintOnSiblingNode(path, printed);
        return printed;
      } catch (error) {
        console.error(error);
        const printed = [printRawText(path, options)];
        saveCurrentPrintOnSiblingNode(path, printed);
        return printed;
      }
    }

    // Nothing to embed, so move on to the regular printer.
    return;
  };
}

/**
 * Stops Prettier from visiting the children of template nodes, because `embed`
 * prints each template as a whole.
 */
function getVisitorKeys(node: NodeType, nonTraversableKeys: Set<string>) {
  return node && isGlimmerTemplate(node)
    ? []
    : printer.getVisitorKeys?.(node, nonTraversableKeys) || [];
}

/**
 * Prints statements that contain a template with the estree printer, then
 * removes the semicolons and `export default` it printed so the plugin controls
 * them. Adds `export default` back when `templateExportDefault` is set.
 *
 * For other nodes, adds a semicolon to the end of the previous template when
 * `semi` is set and the node would otherwise be read as a continuation of the
 * template, then prints the node with the estree printer.
 */
function print(
  path: AstPath<NodeType>,
  options: PluginOptions<NodeType>,
  print: Parameters<Printer<NodeType>['print']>[2],
  args?: unknown,
) {
  const { node } = path;

  if (isGlimmerTemplateParent(node)) {
    if (isPrettierIgnored(path)) {
      return printRawText(path, options);
    }

    let printed = printer.print(path, options, print, args);

    assert('Expected Glimmer doc to be an array', Array.isArray(printed));
    trimPrinted(printed);

    // Remove semicolons so we can manage them ourselves
    if (doesDocMatchString(printed[0], ';')) {
      printed.shift();
    }
    if (doesDocMatchString(printed.at(-1), ';')) {
      printed.pop();
    }

    trimPrinted(printed);

    // Always remove export default so we start with a blank slate.
    // Prettier 3.10+ prints an empty string between `export` and `default`.
    const defaultIndex = printed.findIndex(
      (doc, index) => index > 0 && !doesDocMatchString(doc, ''),
    );
    if (
      doesDocMatchString(printed[0], 'export') &&
      doesDocMatchString(printed[defaultIndex], 'default')
    ) {
      printed = printed.slice(defaultIndex + 1);
      trimPrinted(printed);
    }

    if (options.templateExportDefault) {
      printed.unshift('export ', 'default ');
    }

    saveCurrentPrintOnSiblingNode(path, printed);

    return printed;
  }

  if (options.semi && node?.extra?.['prevTemplatePrinted']) {
    fixPreviousPrint(
      node.extra['prevTemplatePrinted'] as AST.builders.Doc[],
      path,
      options,
      print,
      args,
    );
  }

  return printer.print(path, options, print, args);
}

/** Prints nodes marked with `prettier-ignore` as their original source text. */
function printPrettierIgnored(
  path: AstPath<NodeType>,
  options: PluginOptions<NodeType>,
) {
  return printRawText(path, options);
}

export const printers: Record<string, Printer<NodeType>> = {
  [PRINTER_NAME]: {
    ...printer,
    // @ts-expect-error: Type <...> is not assignable to <...>
    embed,
    getVisitorKeys,
    print,
    printPrettierIgnored,
  },
};
