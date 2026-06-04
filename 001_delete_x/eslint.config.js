// eslint.config.js
import globals from 'globals';
import pluginJs from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';

/** @type {import('eslint').Linter.Config[]} */
export default [
  {
    // Aplicar a los archivos JavaScript del proyecto
    files: ['**/*.js', '**/*.mjs'],
    
    languageOptions: {
      ecmaVersion: 'latest', // Soporte para las últimas características de JavaScript (ES2024+)
      sourceType: 'module',  // Permite el uso de import/export nativos
      globals: {
        ...globals.browser // Define las globales del navegador (window, document, fetch, etc.)
      }
    }
  },
  
  // Utiliza las reglas recomendadas por defecto de ESLint
  pluginJs.configs.recommended,

  // Desactiva las reglas de ESLint que entren en conflicto con Prettier
  eslintConfigPrettier,

  // Reglas personalizadas
  {
    rules: {
      'no-unused-vars': 'warn', // Cambia a advertencia las variables o funciones sin usar
      'no-console': 'off'       // Permite console.log, muy útil para scripts de automatización web
    }
  }
];
