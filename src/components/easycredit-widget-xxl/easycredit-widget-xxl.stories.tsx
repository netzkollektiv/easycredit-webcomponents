import { buildAttributes } from '../../../.storybook/helpers'

export default {
  title: "Marketing/Widget XXL",
  parameters: {
    docs: {
      description: {
        component:
          "The XXL widget is a large installment calculator, e.g. for the product detail page, a landing page or the cart. With a fixed amount (optionally together with a product name and image), the customer only chooses the duration and sees the resulting monthly installment. Without an amount, a slider additionally lets the customer choose the purchase amount (Kaufbetrag) within the financing limits of the webshop.",
      }
    }
  },
  argTypes: {
    webshopId: {
      description: 'the identifier of the webshop'
    },
    amount: {
      description: 'the fixed purchase amount (Kaufbetrag), usually the product price. If omitted, a slider lets the customer choose the amount (optional)',
      table: { category: 'optional' }
    },
    productName: {
      description: 'the name of the product (optional)',
      table: { category: 'optional' }
    },
    productImage: {
      description: 'the URL of a product image (optional)',
      table: { category: 'optional' }
    },
    heading: {
      description: 'the heading of the calculator (optional)',
      table: { category: 'optional', defaultValue: { summary: 'Entspannt finanzieren' } }
    },
    imagePosition: {
      description: 'where the product image is shown: small next to the product name (inline) or large above the calculator (top)',
      control: 'radio',
      options: ['inline', 'top'],
      table: { category: 'optional', defaultValue: { summary: 'inline' } }
    },
    defaultAmount: {
      description: 'the preselected amount of the slider, if no amount is given (optional)',
      table: { category: 'optional', defaultValue: { summary: '1000' } }
    },
    amountStep: {
      description: 'the step size of the amount slider (optional)',
      table: { category: 'optional', defaultValue: { summary: '50' } }
    },
    disableFlexprice: {
      description: 'if this option is set, interest flexibility is not considered in the calculation',
      table: { category: 'optional', defaultValue: { summary: 'false' } }
    }
  }
};

const args = {
  webshopId: '2.de.9999.9999',
  amount: '',
  productName: '',
  productImage: '',
  disableFlexprice: false
}

const Template = (args) => `<easycredit-widget-xxl ${buildAttributes(args).join(' ')}></easycredit-widget-xxl>`;

export const WidgetXxlSlider = Template.bind({});
WidgetXxlSlider.storyName = 'amount slider (no amount)'
WidgetXxlSlider.args = args

export const WidgetXxlAmount = Template.bind({});
WidgetXxlAmount.storyName = 'fixed amount'
WidgetXxlAmount.args = {
  ...args,
  amount: 1299
}

export const WidgetXxlProduct = Template.bind({});
WidgetXxlProduct.storyName = 'product with name and image'
WidgetXxlProduct.args = {
  ...args,
  amount: 1299,
  productName: 'Sofa Lounge, 3-Sitzer, Stoff anthrazit',
  productImage: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800'
}

export const WidgetXxlProductImageTop = Template.bind({});
WidgetXxlProductImageTop.storyName = 'product with image on top'
WidgetXxlProductImageTop.args = {
  ...WidgetXxlProduct.args,
  imagePosition: 'top'
}

export const WidgetXxlBelow = Template.bind({});
WidgetXxlBelow.storyName = 'Boundary display (< 200 EUR)'
WidgetXxlBelow.args = {
  ...args,
  amount: 99,
  productName: 'Kopfhörer'
}

export const WidgetXxlWithoutFlexprice = Template.bind({});
WidgetXxlWithoutFlexprice.storyName = 'without interest flex'
WidgetXxlWithoutFlexprice.args = {
  ...args,
  disableFlexprice: true
}
