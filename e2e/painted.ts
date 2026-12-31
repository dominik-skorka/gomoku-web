import type { Locator } from "@playwright/test";

/**
 * The colour that the background of an element has on the screen: its own over
 * those of the elements around it, as most of them are partly transparent.
 */
export const paintedColour = (element: Locator) =>
  element.evaluate((e) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    const colours = [];
    for (let at: Element | null = e; at; at = at.parentElement) colours.unshift(getComputedStyle(at).backgroundColor);
    for (const colour of colours) {
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
    }
    return context.getImageData(0, 0, 1, 1).data.join();
  });
