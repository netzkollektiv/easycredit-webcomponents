export default {
  stories: [
    './stories/*.mdx',
    '../src/**/*.stories.@(js|jsx|ts|tsx)',
  ],
  addons: [
    '@storybook/addon-links',
    '@storybook/addon-docs',
    '@chromatic-com/storybook',
    '@storybook/addon-a11y',
  ],
  framework: {
    name: '@storybook/html-vite',
    options: {},
  },
  staticDirs: ['../dist'],
  docs: {},
  // Optional: deploy a preview under another path, e.g. STORYBOOK_BASE_PATH=/docs/foo/
  previewHead: (head) => process.env.STORYBOOK_BASE_PATH
    ? head.replace('https://netzkollektiv.com/docs/easycredit-components/', 'https://netzkollektiv.com' + process.env.STORYBOOK_BASE_PATH)
    : head,
  async viteFinal(config, { configType }) {
    if (configType === 'PRODUCTION') {
      config.base = process.env.STORYBOOK_BASE_PATH || '/docs/easycredit-components/';
    }
    return config;
  },
};
