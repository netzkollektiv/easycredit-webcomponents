import { Component, Host, Prop, State, Watch, h } from '@stencil/core';
import { getWebshopInfo, fetchInstallmentPlans, getAssetUrl, applyAssetsUrl } from '../../utils/utils';
import { WebshopInfo } from '../../types';

interface XxlPlan {
  numberOfInstallments: number,
  installment: number,
  lastInstallment: number,
  totalValue: number,
  totalInterest: number,
  effectiveInterestRate: number,
  nominalInterestRate: number
}

const SLIDER_FETCH_DELAY_MS = 200;

@Component({
  tag: 'easycredit-widget-xxl',
  styleUrl: 'easycredit-widget-xxl.scss',
  shadow: {
    delegatesFocus: true
  },
})
export class EasycreditWidgetXxl {

  /** the identifier of the webshop */
  @Prop() webshopId: string
  /** the fixed purchase amount (Kaufbetrag); if omitted, a slider lets the customer choose the amount */
  @Prop() amount: number
  /** the product name, shown together with the purchase amount */
  @Prop() productName: string
  /** the URL of a product image */
  @Prop() productImage: string
  /** the heading of the calculator */
  @Prop() heading: string = 'Entspannt finanzieren'
  /** where the product image is shown: 'inline' (small, next to the product name) or 'top' (large, above the calculator) */
  @Prop() imagePosition: 'inline' | 'top' = 'inline'
  /** the preselected amount of the slider, if no amount is given */
  @Prop() defaultAmount: number = 1000
  /** the step size of the amount slider */
  @Prop() amountStep: number = 50
  /** if this option is set, interest flexibility is not considered in the calculation */
  @Prop() disableFlexprice: boolean = false

  @State() webshopInfo: WebshopInfo = null
  @State() selectedAmount: number = null
  @State() plans: XxlPlan[] = []
  @State() selectedDuration: number = null
  @State() example: string = null
  @State() loading: boolean = false

  private requestId = 0
  private fetchTimer: number = null

  connectedCallback() {
    applyAssetsUrl(EasycreditWidgetXxl)
  }

  disconnectedCallback() {
    if (this.fetchTimer !== null) {
      window.clearTimeout(this.fetchTimer)
      this.fetchTimer = null
    }
  }

  async componentWillLoad() {
    try {
      this.webshopInfo = await getWebshopInfo(this.webshopId)
    } catch (e) {
      console.error(e)
      return
    }
    this.selectedAmount = this.hasFixedAmount() ? Number(this.amount) : this.clampAmount(this.defaultAmount)
    await this.loadPlans(this.selectedAmount)
  }

  @Watch('amount')
  async onAmountChanged(amount: number) {
    if (!this.webshopInfo) {
      return
    }
    this.selectedAmount = this.hasFixedAmount() ? Number(amount) : this.clampAmount(this.selectedAmount ?? this.defaultAmount)
    await this.loadPlans(this.selectedAmount)
  }

  @Watch('disableFlexprice')
  async onFlexpriceChanged() {
    if (this.webshopInfo && this.selectedAmount !== null) {
      await this.loadPlans(this.selectedAmount)
    }
  }

  private hasFixedAmount(): boolean {
    return this.amount !== undefined && this.amount !== null && String(this.amount) !== '' && !isNaN(Number(this.amount))
  }

  private isInstallmentActive(): boolean {
    return !!this.webshopInfo?.installmentPaymentActive
  }

  private minAmount(): number {
    return Math.ceil(this.webshopInfo.minInstallmentValue)
  }

  private maxAmount(): number {
    return Math.floor(this.webshopInfo.maxInstallmentValue)
  }

  private clampAmount(amount: number): number {
    const value = Number(amount)
    if (isNaN(value)) {
      return this.minAmount()
    }
    return Math.min(this.maxAmount(), Math.max(this.minAmount(), value))
  }

  private isWithinLimits(amount: number): boolean {
    return amount >= this.webshopInfo.minInstallmentValue && amount <= this.webshopInfo.maxInstallmentValue
  }

  private async loadPlans(amount: number) {
    if (!this.isInstallmentActive() || !this.isWithinLimits(amount)) {
      this.plans = []
      this.example = null
      return
    }

    const requestId = ++this.requestId
    this.loading = true
    try {
      const opts = this.disableFlexprice ? { withoutFlexprice: true } : null
      const container = await fetchInstallmentPlans(this.webshopId, amount, opts)
      if (requestId !== this.requestId) {
        return
      }
      const installmentPlans = container?.installmentPlans?.find(() => true)
      const plans = (installmentPlans?.plans || [])
        .map(plan => this.normalizePlan(plan))
        .sort((a, b) => a.numberOfInstallments - b.numberOfInstallments)

      this.plans = plans
      this.example = installmentPlans?.example ?? null
      this.selectedDuration = this.pickDuration(plans, this.selectedDuration)
    } catch (e) {
      if (requestId === this.requestId) {
        this.plans = []
        this.example = null
      }
      console.error(e)
    } finally {
      if (requestId === this.requestId) {
        this.loading = false
      }
    }
  }

  private normalizePlan(plan: any): XxlPlan {
    return {
      numberOfInstallments: Number(plan.numberOfInstallments),
      installment: parseFloat(plan.installment),
      lastInstallment: parseFloat(plan.lastInstallment),
      totalValue: parseFloat(plan.totalValue),
      totalInterest: parseFloat(plan.totalInterest),
      effectiveInterestRate: parseFloat(plan.effectiveInterestRate),
      nominalInterestRate: parseFloat(plan.nominalInterestRate)
    }
  }

  /**
   * The longest duration covered by a 0 % interest flexibilisation, if the
   * webshop offers one (e.g. "0,00 % Zinsen bei Laufzeiten bis 12 Monate").
   */
  private getInterestFreeMaxInstallments(): number {
    const flex = this.webshopInfo?.['interestRateFlexibilisation']
    if (this.disableFlexprice || !flex || flex.interestRate === null || flex.interestRate === undefined) {
      return null
    }
    const maxInstallments = Number(flex.maxInstallments)
    return Number(flex.interestRate) === 0 && maxInstallments > 0 ? maxInstallments : null
  }

  /**
   * Keeps the chosen duration when the amount changes. Without a previous
   * choice, the longest interest-free duration is preselected if the webshop
   * offers 0 % interest; otherwise the longest duration and thus the lowest
   * monthly installment.
   */
  private pickDuration(plans: XxlPlan[], previous: number): number {
    if (plans.length === 0) {
      return null
    }
    if (previous === null) {
      const interestFreeMax = this.getInterestFreeMaxInstallments()
      const interestFree = interestFreeMax !== null
        ? plans.filter(plan => plan.numberOfInstallments <= interestFreeMax)
        : []
      const candidates = interestFree.length > 0 ? interestFree : plans
      return candidates[candidates.length - 1].numberOfInstallments
    }
    return plans.reduce((best, plan) =>
      Math.abs(plan.numberOfInstallments - previous) < Math.abs(best.numberOfInstallments - previous) ? plan : best
    ).numberOfInstallments
  }

  private getSelectedPlan(): XxlPlan {
    return this.plans.find(plan => plan.numberOfInstallments === this.selectedDuration) ?? null
  }

  private getSelectedPlanIndex(): number {
    return Math.max(0, this.plans.findIndex(plan => plan.numberOfInstallments === this.selectedDuration))
  }

  private onAmountInput(e: Event) {
    this.selectedAmount = Number((e.target as HTMLInputElement).value)

    if (this.fetchTimer !== null) {
      window.clearTimeout(this.fetchTimer)
    }
    this.fetchTimer = window.setTimeout(() => {
      this.fetchTimer = null
      this.loadPlans(this.selectedAmount)
    }, SLIDER_FETCH_DELAY_MS)
  }

  private onDurationInput(e: Event) {
    const index = Number((e.target as HTMLInputElement).value)
    const plan = this.plans[index]
    if (plan) {
      this.selectedDuration = plan.numberOfInstallments
    }
  }

  private formatEuro(amount: number, fractionDigits: number = 0): string {
    return amount.toLocaleString('de-DE', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits
    }) + ' €'
  }

  private formatInstallment(amount: number): string {
    return this.formatEuro(amount, Number.isInteger(amount) ? 0 : 2)
  }

  private formatRate(rate: number): string {
    return rate.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %'
  }

  private sliderProgress(value: number, min: number, max: number): string {
    if (max <= min) {
      return '100%'
    }
    return ((value - min) / (max - min) * 100) + '%'
  }

  private getHeader() {
    return (
      <div class="ec-widget-xxl__header">
        <h2 class="ec-widget-xxl__heading">{this.heading}</h2>
        <img
          class="ec-widget-xxl__logo"
          alt="easyCredit"
          src={getAssetUrl('/easycredit-components/assets/easycredit-logo.svg')}
        />
      </div>
    )
  }

  private getFlexpriceBadge() {
    const flex = this.webshopInfo?.['interestRateFlexibilisation']
    if (this.disableFlexprice || !flex || flex.interestRate === null || flex.interestRate === undefined) {
      return
    }
    return (
      <div class="ec-widget-xxl__badges">
        <span class="ec-widget-xxl__badge">
          {this.formatRate(Number(flex.interestRate))} Zinsen bei Laufzeiten bis {flex.maxInstallments} Monate
        </span>
      </div>
    )
  }

  private isImageOnTop(): boolean {
    return this.imagePosition === 'top' && !!this.productImage
  }

  private getTopImage() {
    if (!this.isImageOnTop()) {
      return
    }
    return (
      <div class="ec-widget-xxl__image">
        <img src={this.productImage} alt={this.productName ?? ''} loading="lazy" />
      </div>
    )
  }

  private getProduct() {
    const showInlineImage = !!this.productImage && !this.isImageOnTop()
    if (!this.productName && !showInlineImage) {
      return
    }
    return (
      <div class={{ 'ec-widget-xxl__product': true, 'ec-widget-xxl__product--plain': !showInlineImage }}>
        {showInlineImage &&
          <div class="ec-widget-xxl__product-image">
            <img src={this.productImage} alt={this.productName ?? ''} loading="lazy" />
          </div>
        }
        <div class="ec-widget-xxl__product-info">
          {this.productName && <span class="ec-widget-xxl__product-name">{this.productName}</span>}
          {this.hasFixedAmount() &&
            <span class="ec-widget-xxl__product-price">{this.formatEuro(Number(this.amount), 2)}</span>
          }
        </div>
      </div>
    )
  }

  private getAmountControl() {
    if (this.hasFixedAmount()) {
      if (this.productName || (this.productImage && !this.isImageOnTop())) {
        return
      }
      return (
        <div class="ec-widget-xxl__row">
          <span class="ec-widget-xxl__label">Kaufbetrag</span>
          <span class="ec-widget-xxl__value">{this.formatEuro(Number(this.amount), 2)}</span>
        </div>
      )
    }

    const min = this.minAmount()
    const max = this.maxAmount()
    return (
      <div class="ec-widget-xxl__control">
        <div class="ec-widget-xxl__row">
          <label class="ec-widget-xxl__label" htmlFor="ec-widget-xxl-amount">Kaufbetrag</label>
          <span class="ec-widget-xxl__value">{this.formatEuro(this.selectedAmount)}</span>
        </div>
        <input
          id="ec-widget-xxl-amount"
          class="ec-widget-xxl__slider"
          type="range"
          min={min}
          max={max}
          step={this.amountStep}
          value={this.selectedAmount}
          aria-valuetext={this.formatEuro(this.selectedAmount)}
          style={{ '--ec-slider-progress': this.sliderProgress(this.selectedAmount, min, max) }}
          onInput={(e) => this.onAmountInput(e)}
        />
        <div class="ec-widget-xxl__range">
          <span>{this.formatEuro(min)}</span>
          <span>{this.formatEuro(max)}</span>
        </div>
      </div>
    )
  }

  private getDurationControl() {
    if (this.plans.length === 0) {
      return
    }
    const index = this.getSelectedPlanIndex()
    const max = this.plans.length - 1
    return (
      <div class="ec-widget-xxl__control">
        <div class="ec-widget-xxl__row">
          <label class="ec-widget-xxl__label" htmlFor="ec-widget-xxl-duration">Laufzeit</label>
          <span class="ec-widget-xxl__value">{this.selectedDuration} Monate</span>
        </div>
        <input
          id="ec-widget-xxl-duration"
          class="ec-widget-xxl__slider ec-widget-xxl__slider--duration"
          type="range"
          min={0}
          max={max}
          step={1}
          value={index}
          disabled={max === 0}
          aria-valuetext={`${this.selectedDuration} Monate`}
          style={{ '--ec-slider-progress': this.sliderProgress(index, 0, max) }}
          onInput={(e) => this.onDurationInput(e)}
        />
        <div class="ec-widget-xxl__range">
          <span>{this.plans[0].numberOfInstallments} Monate</span>
          <span>{this.plans[max].numberOfInstallments} Monate</span>
        </div>
      </div>
    )
  }

  private getResult() {
    const plan = this.getSelectedPlan()
    if (!plan) {
      return
    }
    return (
      <div class={{ 'ec-widget-xxl__result': true, 'is-loading': this.loading }} aria-live="polite">
        <div class="ec-widget-xxl__row ec-widget-xxl__row--rate">
          <span class="ec-widget-xxl__label">monatl. Rate</span>
          <span class="ec-widget-xxl__rate">{this.formatInstallment(plan.installment)}</span>
        </div>
        <dl class="ec-widget-xxl__details">
          <div>
            <dt>Gesamtbetrag</dt>
            <dd>{this.formatEuro(plan.totalValue, 2)}</dd>
          </div>
          <div>
            <dt>Zinsen</dt>
            <dd>{this.formatEuro(plan.totalInterest, 2)}</dd>
          </div>
          <div>
            <dt>eff. Jahreszins</dt>
            <dd>{this.formatRate(plan.effectiveInterestRate)}</dd>
          </div>
        </dl>
      </div>
    )
  }

  private getOutOfLimits() {
    const info = this.webshopInfo
    const amount = Number(this.amount)
    const limit = amount < info.minInstallmentValue
      ? <span>Finanzieren ab <em>{this.formatEuro(info.minInstallmentValue)} Kaufbetrag</em></span>
      : <span>Finanzieren bis <em>{this.formatEuro(info.maxInstallmentValue)} Kaufbetrag</em></span>
    return <div class="ec-widget-xxl__notice">{limit} mit easyCredit-Ratenkauf.</div>
  }

  private getFooter() {
    return (
      <div class="ec-widget-xxl__footer">
        <p class="ec-widget-xxl__hint">
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 13 14" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12.25 7C12.25 10.1756 9.67564 12.75 6.5 12.75C3.32436 12.75 0.75 10.1756 0.75 7C0.75 3.82436 3.32436 1.25 6.5 1.25C9.67564 1.25 12.25 3.82436 12.25 7Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            <rect x="5.75" y="5.7" width="1.5" height="4.75" rx="0.75" fill="currentColor" />
            <circle cx="6.5" cy="4.3" r="0.75" fill="currentColor" />
          </svg>
          <strong>Hinweis:</strong>&nbsp;Kreditaufnahme kostet Geld
        </p>
        {this.example && <p class="ec-widget-xxl__example" innerHTML={this.example} />}
      </div>
    )
  }

  render() {
    if (!this.webshopInfo || !this.isInstallmentActive() || this.selectedAmount === null) {
      return
    }

    const outOfLimits = this.hasFixedAmount() && !this.isWithinLimits(Number(this.amount))

    return (
      <Host>
        <div class={{ 'ec-widget-xxl': true, 'ec-widget-xxl--image-top': this.isImageOnTop() }}>
          {this.getTopImage()}

          <div class="ec-widget-xxl__body">
            {this.getHeader()}
            {!outOfLimits && this.getFlexpriceBadge()}
            {this.getProduct()}

            {outOfLimits ? this.getOutOfLimits() : [
              this.getAmountControl(),
              this.getDurationControl(),
              this.getResult(),
              this.getFooter()
            ]}
          </div>
        </div>
      </Host>
    )
  }
}
