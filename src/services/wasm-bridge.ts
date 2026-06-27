/**
 * WASM Bridge Service
 * Provides integration with WebAssembly modules for computationally intensive operations
 * Supports both wasm-bindgen (browser-compatible) and native Node.js WASM
 */

import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// ============================================
// TYPES
// ============================================

export interface WasmExports {
  memory: WebAssembly.Memory;
  [key: string]: unknown;
}

export interface WasmInstance {
  instance: WebAssembly.Instance;
  exports: WasmExports;
}

export interface WasmFunctionResult {
  score?: number;
  breakdown?: Record<string, number>;
  [key: string]: unknown;
}

interface InvokeOptions {
  memory?: WebAssembly.Memory;
  parseJson?: boolean;
}

// ============================================
// WASM FILE MANAGEMENT
// ============================================

/**
 * Get the configured WASM path from environment
 */
export function getWasmPath(): string {
  const wasmPath = process.env.WASM_PATH;
  if (!wasmPath) {
    throw new Error('WASM_PATH environment variable is not set');
  }
  return wasmPath;
}

/**
 * Check if a WASM file exists at the given path
 */
export function wasmFileExists(wasmPath: string): boolean {
  try {
    return fs.existsSync(wasmPath);
  } catch {
    return false;
  }
}

// ============================================
// WASM LOADING AND INSTANTIATION
// ============================================

// Cache for compiled WASM modules
const wasmModuleCache = new Map<string, WebAssembly.Module>();
const wasmInstanceCache = new Map<string, WasmInstance>();

/**
 * Load and compile a WASM module from file
 * Uses Node.js native WebAssembly API
 */
export async function loadWasmModule(wasmPath: string): Promise<WebAssembly.Module> {
  // Check cache first
  if (wasmModuleCache.has(wasmPath)) {
    return wasmModuleCache.get(wasmPath)!;
  }

  // Read the WASM binary file
  const wasmBuffer = await fs.promises.readFile(wasmPath);
  const wasmBytes = new Uint8Array(wasmBuffer);

  // Compile the WASM module
  const module = await WebAssembly.compile(wasmBytes);
  
  // Cache the compiled module
  wasmModuleCache.set(wasmPath, module);
  
  return module;
}

/**
 * Instantiate a WASM module with imports
 */
export async function instantiateWasm(
  wasmPath: string,
  importObject: WebAssembly.Imports = {}
): Promise<WasmInstance> {
  // Check instance cache
  if (wasmInstanceCache.has(wasmPath)) {
    return wasmInstanceCache.get(wasmPath)!;
  }

  const module = await loadWasmModule(wasmPath);
  
  // Create default import object if not provided
  const defaultImports: WebAssembly.Imports = {
    env: {
      memory: new WebAssembly.Memory({ initial: 256, maximum: 65536 }),
      ...importObject.env,
    },
    ...importObject,
  };

  // Instantiate the module
  const instance = await WebAssembly.instantiate(module, defaultImports);
  
  const result: WasmInstance = {
    instance,
    exports: instance.exports as WasmExports,
  };
  
  // Cache the instance
  wasmInstanceCache.set(wasmPath, result);
  
  return result;
}

/**
 * Clear WASM caches (useful for testing or hot-reloading)
 */
export function clearWasmCaches(): void {
  wasmModuleCache.clear();
  wasmInstanceCache.clear();
}

// ============================================
// FUNCTION INVOCATION
// ============================================

/**
 * Invoke a WASM function by name
 * Handles memory management and JSON serialization/deserialization
 */
export async function invokeWasmFunction(
  wasmPath: string,
  functionName: string,
  inputData: Record<string, unknown>,
  options: InvokeOptions = {}
): Promise<WasmFunctionResult> {
  // Resolve the WASM path
  const resolvedPath = path.isAbsolute(wasmPath) 
    ? wasmPath 
    : path.resolve(process.cwd(), wasmPath);

  if (!wasmFileExists(resolvedPath)) {
    throw new Error(`WASM file not found: ${resolvedPath}`);
  }

  // Instantiate the WASM module
  const { exports } = await instantiateWasm(resapsedPath, {
    env: options.memory ? { memory: options.memory } : undefined,
  });

  // Find the exported function
  const wasmFunction = exports[functionName];
  if (typeof wasmFunction !== 'function') {
    throw new Error(`WASM function not found: ${functionName}`);
  }

  // Serialize input data to JSON and write to WASM memory
  const inputJson = JSON.stringify(inputData);
  
  // Allocate memory for input in WASM
  const inputEncoder = new TextEncoder();
  const inputBytes = inputEncoder.encode(inputJson);
  
  // Use WASM memory to pass data (if exported memory is available)
  if (exports.memory) {
    const memory = exports.memory as WebAssembly.Memory;
    const inputPtr = allocateInWasmMemory(memory, inputBytes.length);
    writeToWasmMemory(memory, inputPtr, inputBytes);
    
    // Call the WASM function with pointer and length
    const wasmResult = (wasmFunction as (ptr: number, len: number) => number)(
      inputPtr,
      inputBytes.length
    );
    
    // Read result from WASM memory
    const resultJson = readFromWasmMemory(memory, wasmResult);
    
    return options.parseJson !== false 
      ? JSON.parse(resultJson) as WasmFunctionResult
      : { result: resultJson };
  } else {
    // Fallback: Call with serialized JSON string (if WASM supports it)
    const wasmResult = (wasmFunction as (jsonPtr: number) => number)(inputJson);
    
    if (typeof wasmResult === 'number') {
      return { score: wasmResult };
    }
    
    return wasmResult as WasmFunctionResult;
  }
}

/**
 * Allocate memory in WASM linear memory and return pointer
 */
function allocateInWasmMemory(memory: WebAssembly.Memory, size: number): number {
  const buffer = memory.buffer;
  const view = new Uint8Array(buffer);
  
  // Simple allocator: find free space after current data
  // In production, you'd want a proper allocator
  const ptr = view.length;
  
  // Grow memory if needed
  if (ptr + size > buffer.byteLength) {
    memory.grow(Math.ceil((ptr + size - buffer.byteLength) / 65536) + 1);
  }
  
  return ptr;
}

/**
 * Write bytes to WASM memory
 */
function writeToWasmMemory(memory: WebAssembly.Memory, ptr: number, data: Uint8Array): void {
  const view = new Uint8Array(memory.buffer);
  view.set(data, ptr);
}

/**
 * Read string from WASM memory (null-terminated)
 */
function readFromWasmMemory(memory: WebAssembly.Memory, ptr: number): string {
  const view = new Uint8Array(memory.buffer);
  let end = ptr;
  
  // Find null terminator
  while (view[end] !== 0) {
    end++;
  }
  
  const bytes = view.slice(ptr, end);
  const decoder = new TextDecoder();
  return decoder.decode(bytes);
}

// ============================================
// WASM BINDGEN COMPATIBLE INTEGRATION
// ============================================

/**
 * Load and use a wasm-bindgen generated WASM module
 * This provides a more ergonomic JS-friendly interface
 */
export async function loadWasmBindgenModule<T extends Record<string, unknown>>(
  wasmPath: string
): Promise<T> {
  const resolvedPath = path.isAbsolute(wasmPath) 
    ? wasmPath 
    : path.resolve(process.cwd(), wasmPath);

  // Dynamic import for ESM wasm-bindgen modules
  // This works with modules that use wasm-pack or similar tools
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const wasmModule = require(resolvedPath);
    return wasmModule;
  } catch (error) {
    throw new Error(`Failed to load wasm-bindgen module: ${resolvedPath}. Error: ${error}`);
  }
}

/**
 * Initialize and call a wasm-bindgen module function
 */
export async function callWasmBindgenFunction<TInput, TOutput>(
  modulePath: string,
  initFn: () => Promise<Record<string, unknown>>,
  callFn: (input: TInput) => TOutput,
  input: TInput
): Promise<TOutput> {
  // Initialize the WASM module
  const wasmExports = await initFn();
  
  // Ensure the required function exists
  if (typeof callFn !== 'function') {
    throw new Error(`Function not found in wasm-bindgen module: ${modulePath}`);
  }
  
  // Call the function with input
  return callFn(input);
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Check if WASM is supported in the current environment
 */
export function isWasmSupported(): boolean {
  return typeof WebAssembly !== 'undefined' && 
         typeof WebAssembly.instantiate === 'function';
}

/**
 * Get WASM memory info from a loaded module
 */
export function getWasmMemoryInfo(wasmPath: string): { initial: number; maximum: number } | null {
  const cached = wasmInstanceCache.get(wasmPath);
  if (cached?.exports.memory) {
    const memory = cached.exports.memory as WebAssembly.Memory;
    return {
      initial: memory.buffer.byteLength / 65536,
      maximum: memory.buffer.byteLength / 65536,
    };
  }
  return null;
}

/**
 * Log WASM execution for debugging
 */
export function logWasmExecution(
  wasmPath: string,
  functionName: string,
  input: Record<string, unknown>,
  output: WasmFunctionResult,
  executionTime: number
): void {
  if (process.env.NODE_ENV === 'development') {
    console.log('[WASM Bridge]', {
      module: wasmPath,
      function: functionName,
      input,
      output,
      executionTimeMs: executionTime,
    });
  }
}
