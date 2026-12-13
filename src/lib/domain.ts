/** Where a case study runs, derived from its stack rather than hand-assigned. */
export type Domain = 'cpu' | 'gpu';

const GPU_STACK = /glsl|hlsl|shader|opengl|vulkan|cuda|webgpu|directx/i;

export function domainOf(stack: string[]): Domain {
  return stack.some((item) => GPU_STACK.test(item)) ? 'gpu' : 'cpu';
}
