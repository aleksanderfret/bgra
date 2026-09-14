/** Ambient for Next/Vite inlined env (no @types/node in components). */
declare const process: {
  env: {
    NODE_ENV?: string;
    BGA_EVAL_ENABLED?: string;
  };
};
