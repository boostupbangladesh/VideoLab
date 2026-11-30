import React from 'react';
import ReactDOM from 'react-dom/client';
import { initLanguage } from '@videolab/i18n';
import { followLanguageDictionary } from '@videolab/i18n/translate';
import App from './App';
import './index.css';

initLanguage();
followLanguageDictionary();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
