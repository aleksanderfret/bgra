/** Ambient for Next inlined env (no @types/node in pages). */
declare const process: {
  env: {
    NODE_ENV?: string;
    BGA_EVAL_ENABLED?: string;
  };
};
