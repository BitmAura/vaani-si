/**
 * VANNI Public Marketing Website Generator
 * Produces high-converting, accessible, and SEO-optimized HTML pages.
 * Strictly adheres to the VANNI design system (no AI cliches, no fake stats/logos).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB_DIR = fileURLToPath(new URL('.', import.meta.url));

// Shared SEO & Header Helper
function renderHead({ title, description, canonicalUrl, schemaJson }) {
  return `
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${canonicalUrl}">
  
  <!-- Open Graph -->
  <meta property="og:type" content="website">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:site_name" content="VANNI">
  <meta property="og:locale" content="en_IN">
  
  <!-- Twitter Cards -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  
  <!-- Fonts: Inter, Noto Sans Kannada, JetBrains Mono -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+Kannada:wght@400;600;700&display=swap" rel="stylesheet">
  
  <!-- VANNI Design System -->
  <link rel="stylesheet" href="/assets/vanni.css">

  <style>
    .vanni-hero-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    .vanni-hero-proof { flex-wrap: wrap; }
    @media (max-width: 1100px) {
      .vanni-steps-grid { grid-template-columns: 1fr 1fr !important; }
    }
    @media (max-width: 860px) {
      .vanni-desktop-nav { display: none !important; }
      .vanni-nav-desktop-cta { display: none !important; }
      .vanni-mobile-menu-btn { display: inline-flex !important; align-items: center; justify-content: center; min-width: 40px; min-height: 36px; color: var(--vanni-text-primary); }
      .vanni-hero-grid { grid-template-columns: 1fr !important; gap: 32px !important; }
      .vanni-comparison-grid { grid-template-columns: 1fr !important; }
      .vanni-steps-grid { grid-template-columns: 1fr !important; }
      .vanni-page-cta { flex-wrap: wrap; }
    }
    
    @keyframes vanniFadeUp {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .vanni-fade-in {
      animation: vanniFadeUp 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
  </style>

  ${schemaJson ? `<script type="application/ld+json">${JSON.stringify(schemaJson, null, 2)}</script>` : ''}
  `;
}

// Shared Navigation Component
function renderNavigation(activePath = '/') {
  const navItems = [
    { label: 'Product', href: '/features', id: 'features' },
    { label: 'How It Works', href: '/how-it-works', id: 'how-it-works' },
    { label: 'Industries', href: '/industries', id: 'industries' },
    { label: 'Pricing', href: '/pricing', id: 'pricing' },
  ];

  const linksHtml = navItems.map(item => {
    const isActive = activePath === item.href;
    const activeClass = isActive ? 'color: var(--vanni-primary); font-weight: 600;' : 'color: var(--vanni-text-secondary);';
    return `<a href="${item.href}" style="text-decoration: none; font-size: 13px; font-weight: 500; padding: 6px 12px; transition: color 150ms ease; ${activeClass}">${item.label}</a>`;
  }).join('');

  return `
  <header style="height: 64px; background: var(--vanni-surface); border-bottom: 1px solid var(--vanni-border); position: sticky; top: 0; z-index: 50;">
    <div style="max-width: 1200px; margin: 0 auto; height: 100%; display: flex; align-items: center; justify-content: space-between; padding: 0 24px;">
      
      <!-- Brand Logo -->
      <a href="/" style="display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--vanni-text-primary);">
        <div style="width: 32px; height: 32px; border-radius: var(--vanni-radius-md); background: var(--vanni-primary); display: flex; align-items: center; justify-content: center; color: #FFF; font-weight: 800; font-size: 15px; font-family: var(--vanni-font-mono);">
          V
        </div>
        <div>
          <div style="font-weight: 700; font-size: 16px; letter-spacing: -0.02em; line-height: 1;">VANNI</div>
          <div style="font-size: 10px; color: var(--vanni-text-muted); font-weight: 500; margin-top: 2px;">AI Employee Platform</div>
        </div>
      </a>

      <!-- Desktop Nav Links -->
      <nav style="display: flex; align-items: center; gap: 4px;" class="vanni-desktop-nav" aria-label="Main Navigation">
        ${linksHtml}
      </nav>

      <!-- Desktop Action CTAs -->
      <div style="display: flex; align-items: center; gap: 10px;" id="vanni-nav-ctas">
        <a href="/login" id="nav-btn-signin" class="vanni-button vanni-button-ghost vanni-nav-desktop-cta" style="font-size: 13px; font-weight: 500;">Sign In</a>
        <a href="/signup" id="nav-btn-signup" class="vanni-button vanni-button-secondary vanni-nav-desktop-cta" style="font-size: 13px; font-weight: 600;">Create account</a>
        <a href="/app/dashboard" id="nav-btn-dashboard" class="vanni-button vanni-button-primary vanni-nav-desktop-cta" style="font-size: 13px; display: none;">
          <span>Dashboard &rarr;</span>
        </a>
        <button type="button" id="nav-btn-demo" onclick="openDemoModal()" class="vanni-button vanni-button-primary vanni-nav-desktop-cta" style="font-size: 13px;">
          <span>Talk to VANNI</span>
        </button>
        <!-- Mobile Nav Toggle -->
        <button type="button" class="vanni-mobile-menu-btn" onclick="toggleMobileNav()" aria-label="Open menu" aria-expanded="false" aria-controls="vanni-mobile-nav" style="display: none; background: #FFFFFF; border: 1px solid var(--vanni-border); border-radius: var(--vanni-radius-sm); padding: 6px 10px; font-size: 16px; cursor: pointer; color: var(--vanni-text-primary);">
          &#9776;
        </button>
      </div>
      <script>
        (function() {
          try {
            var s = localStorage.getItem('vanni_session');
            if (s && JSON.parse(s).user) {
              var dashBtn = document.getElementById('nav-btn-dashboard');
              var signInBtn = document.getElementById('nav-btn-signin');
              var signUpBtn = document.getElementById('nav-btn-signup');
              var demoBtn = document.getElementById('nav-btn-demo');
              if (dashBtn) dashBtn.style.display = 'inline-flex';
              if (signInBtn) signInBtn.style.display = 'none';
              if (signUpBtn) signUpBtn.style.display = 'none';
              if (demoBtn) demoBtn.style.display = 'none';
            }
          } catch(e) {}
        })();
      </script>

    </div>

    <!-- Mobile Navigation Drawer -->
    <div id="vanni-mobile-nav" style="display: none; position: absolute; top: 64px; left: 0; right: 0; background: #FFFFFF; border-bottom: 1px solid var(--vanni-border); padding: 16px 24px; box-shadow: var(--vanni-shadow-md); flex-direction: column; gap: 12px; z-index: 60;">
      <button type="button" onclick="toggleMobileNav()" aria-label="Close menu" style="align-self: flex-end; background: #FFFFFF; border: 1px solid var(--vanni-border); border-radius: var(--vanni-radius-sm); padding: 6px 12px; font-size: 13px; font-weight: 600; color: var(--vanni-text-primary); cursor: pointer;">Close</button>
      <a href="/features" style="text-decoration: none; font-size: 14px; font-weight: 500; color: var(--vanni-text-primary); padding: 8px 0;">Product Features</a>
      <a href="/how-it-works" style="text-decoration: none; font-size: 14px; font-weight: 500; color: var(--vanni-text-primary); padding: 8px 0;">How It Works</a>
      <a href="/industries" style="text-decoration: none; font-size: 14px; font-weight: 500; color: var(--vanni-text-primary); padding: 8px 0;">Industry Solutions</a>
      <a href="/pricing" style="text-decoration: none; font-size: 14px; font-weight: 500; color: var(--vanni-text-primary); padding: 8px 0;">Pricing Plans</a>
      <div style="border-top: 1px solid var(--vanni-border-subdued); padding-top: 12px; display: flex; gap: 10px;">
        <a href="/login" class="vanni-button vanni-button-secondary" style="flex: 1; text-align: center; text-decoration: none;">Sign In</a>
        <button type="button" onclick="openDemoModal(); toggleMobileNav();" class="vanni-button vanni-button-primary" style="flex: 1;">Talk to VANNI</button>
      </div>
    </div>
  </header>
  `;
}

// Shared Footer Component
function renderFooter() {
  return `
  <footer style="background: var(--vanni-surface); border-top: 1px solid var(--vanni-border); padding: 64px 24px 32px 24px; color: var(--vanni-text-secondary); font-size: 13px;">
    <div style="max-width: 1200px; margin: 0 auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 40px; margin-bottom: 48px;">
      
      <!-- Col 1: Brand Info -->
      <div style="grid-column: span 1.5;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
          <div style="width: 24px; height: 24px; border-radius: var(--vanni-radius-sm); background: var(--vanni-primary); display: flex; align-items: center; justify-content: center; color: #FFF; font-weight: 800; font-size: 12px; font-family: var(--vanni-font-mono);">V</div>
          <span style="font-weight: 700; font-size: 16px; color: var(--vanni-text-primary);">VANNI</span>
        </div>
        <p style="color: var(--vanni-text-secondary); line-height: 1.6; max-width: 280px; margin: 0 0 16px 0;">
          Configurable AI employees that speak your customer's language. Built specifically for regional enterprises across Karnataka.
        </p>
        <div style="display: inline-flex; align-items: center; gap: 6px; font-size: 11px; padding: 4px 8px; background: var(--vanni-surface-subdued); border-radius: var(--vanni-radius-sm); color: var(--vanni-text-muted);">
          <span class="vanni-status-dot vanni-status-dot-live"></span>
          <span>Kannada & Kanglish Runtime Active</span>
        </div>
      </div>

      <!-- Col 2: Product -->
      <div>
        <div style="font-weight: 600; color: var(--vanni-text-primary); margin-bottom: 16px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em;">Product</div>
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <a href="/features" style="color: var(--vanni-text-secondary); text-decoration: none;">Platform Features</a>
          <a href="/how-it-works" style="color: var(--vanni-text-secondary); text-decoration: none;">How It Works</a>
          <a href="/pricing" style="color: var(--vanni-text-secondary); text-decoration: none;">Pricing & Tiers</a>
          <a href="/demo" style="color: var(--vanni-text-secondary); text-decoration: none;">Request Live Demo</a>
          <a href="/login" style="color: var(--vanni-text-secondary); text-decoration: none;">Access Console</a>
        </div>
      </div>

      <!-- Col 3: Industries -->
      <div>
        <div style="font-weight: 600; color: var(--vanni-text-primary); margin-bottom: 16px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em;">Industries</div>
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <a href="/industries/dental" style="color: var(--vanni-text-secondary); text-decoration: none;">Dental & Clinics</a>
          <a href="/industries/healthcare" style="color: var(--vanni-text-secondary); text-decoration: none;">Healthcare & Hospitals</a>
          <a href="/industries/ivf" style="color: var(--vanni-text-secondary); text-decoration: none;">IVF & Fertility</a>
          <a href="/industries/hospitality" style="color: var(--vanni-text-secondary); text-decoration: none;">Hospitality & Resorts</a>
          <a href="/industries/real-estate" style="color: var(--vanni-text-secondary); text-decoration: none;">Real Estate & Layouts</a>
        </div>
      </div>

      <!-- Col 4: Trust & Compliance -->
      <div>
        <div style="font-weight: 600; color: var(--vanni-text-primary); margin-bottom: 16px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em;">Trust & Compliance</div>
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <a href="/security" style="color: var(--vanni-text-secondary); text-decoration: none; font-weight: 600;">Trust & Security Center</a>
          <a href="/security#zero-training" style="color: var(--vanni-text-secondary); text-decoration: none;">Zero Model Training Policy</a>
          <a href="/security#data-residency" style="color: var(--vanni-text-secondary); text-decoration: none;">Indian Data Residency (BLR/BOM)</a>
          <a href="/security#telephony" style="color: var(--vanni-text-secondary); text-decoration: none;">TRAI & Telephony Compliance</a>
          <a href="/security#privacy" style="color: var(--vanni-text-secondary); text-decoration: none;">DPDP Act (2023) Privacy</a>
          <a href="/security#terms" style="color: var(--vanni-text-secondary); text-decoration: none;">Terms of Service</a>
        </div>
      </div>

    </div>

    <!-- Bottom Bar -->
    <div style="max-width: 1200px; margin: 0 auto; padding-top: 24px; border-top: 1px solid var(--vanni-border-subdued); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; font-size: 12px; color: var(--vanni-text-muted);">
      <div>
        &copy; 2026 VANNI Technologies Inc. All rights reserved.
      </div>
      <div style="display: flex; gap: 20px;">
        <a href="/security#privacy" style="color: var(--vanni-text-muted); text-decoration: none;">Privacy</a>
        <a href="/security#terms" style="color: var(--vanni-text-muted); text-decoration: none;">Terms of Service</a>
        <a href="/security#telemetry" style="color: var(--vanni-text-muted); text-decoration: none;">Telemetry</a>
      </div>
    </div>
  </footer>
  `;
}

// Shared "Talk to VANNI" Conversion Modal
function renderConversionModal() {
  return `
  <div id="vanni-demo-modal" style="display: none; position: fixed; inset: 0; background: rgba(15, 23, 42, 0.6); backdrop-filter: blur(4px); z-index: 100; align-items: center; justify-content: center; padding: 16px;" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div style="background: var(--vanni-surface); border: 1px solid var(--vanni-border); border-radius: var(--vanni-radius-xl); box-shadow: var(--vanni-shadow-xl); width: 100%; max-width: 520px; overflow: hidden; animation: vanniModalIn 200ms ease-out;">
      
      <!-- Modal Header -->
      <div style="padding: 20px 24px; border-bottom: 1px solid var(--vanni-border); display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <div style="width: 28px; height: 28px; border-radius: var(--vanni-radius-sm); background: var(--vanni-primary); color: #FFF; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px;">V</div>
          <div>
            <h3 id="modal-title" style="margin: 0; font-size: 16px; font-weight: 700; color: var(--vanni-text-primary);">Talk to VANNI</h3>
            <div style="font-size: 12px; color: var(--vanni-text-muted);">Experience an autonomous regional call demonstration</div>
          </div>
        </div>
        <button type="button" onclick="closeDemoModal()" class="vanni-icon-button" aria-label="Close Modal" style="font-size: 18px;">&times;</button>
      </div>

      <!-- Modal Body -->
      <div id="demo-modal-form-content" style="padding: 24px;">
        <div style="margin-bottom: 20px; padding: 12px 14px; background: var(--vanni-surface-subdued); border: 1px solid var(--vanni-border); border-radius: var(--vanni-radius-md); font-size: 12px; color: var(--vanni-text-secondary); line-height: 1.5;">
          Our AI employee can speak in natural <strong>Kannada</strong> or <strong>Kanglish</strong> to demonstrate lead qualification, appointment booking, and answering business FAQs.
        </div>

        <form id="demo-request-form" onsubmit="handleDemoSubmit(event)">
          <div class="vanni-form-group">
            <label for="demo-industry" class="vanni-label">Your Industry</label>
            <select id="demo-industry" name="industry" class="vanni-select" required>
              <option value="dental">Dental / Specialty Clinic</option>
              <option value="healthcare">Hospital / Healthcare</option>
              <option value="ivf">IVF / Fertility Center</option>
              <option value="real_estate" selected>Real Estate / Plotted Layouts</option>
              <option value="hospitality">Hospitality & Resorts</option>
              <option value="agency">Digital Marketing Agency</option>
              <option value="other">Other Commercial Business</option>
            </select>
          </div>

          <div class="vanni-form-group">
            <label for="demo-phone" class="vanni-label">Phone Number for Demo Call *</label>
            <input type="tel" id="demo-phone" name="phone" placeholder="+91 98450 XXXXX" required class="vanni-input" />
            <div class="vanni-form-hint">Submit your number — a founder will follow up. This is not an automatic dial yet.</div>
          </div>

          <div class="vanni-form-group">
            <label for="demo-name" class="vanni-label">Your Name or Business</label>
            <input type="text" id="demo-name" name="name" placeholder="e.g. Dr. Ramesh / Venkatesh Plots" required class="vanni-input" />
          </div>

          <div style="margin-top: 16px; margin-bottom: 20px; font-size: 11px; color: var(--vanni-text-muted); line-height: 1.4;">
            By requesting a demonstration, you authorize VANNI to initiate a single autonomous voice interaction to the provided number for evaluation purposes. Zero promotional spam.
          </div>

          <div style="display: flex; justify-content: flex-end; gap: 10px;">
            <button type="button" onclick="closeDemoModal()" class="vanni-button vanni-button-secondary">Cancel</button>
            <button type="submit" id="btn-submit-demo" class="vanni-button vanni-button-primary">Request Demo Call</button>
          </div>
        </form>
      </div>

      <!-- Success State -->
      <div id="demo-modal-success-content" style="display: none; padding: 32px 24px; text-align: center;">
        <div style="width: 44px; height: 44px; border-radius: 50%; background: var(--vanni-success-subtle); color: var(--vanni-success); display: inline-flex; align-items: center; justify-content: center; font-size: 20px; margin-bottom: 16px;">
          ✓
        </div>
        <h4 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: var(--vanni-text-primary);">Request received</h4>
        <p style="font-size: 13px; color: var(--vanni-text-secondary); line-height: 1.6; max-width: 360px; margin: 0 auto 24px auto;">
          VANNI has queued your request. You will receive an incoming call shortly to evaluate real regional voice comprehension.
        </p>
        <button type="button" onclick="closeDemoModal()" class="vanni-button vanni-button-primary">Done</button>
      </div>

    </div>
  </div>

  <script>
    function toggleMobileNav() {
      const nav = document.getElementById('vanni-mobile-nav');
      const btn = document.querySelector('.vanni-mobile-menu-btn');
      if (!nav) return;
      const open = nav.style.display !== 'flex';
      nav.style.display = open ? 'flex' : 'none';
      if (btn) {
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        btn.textContent = open ? '×' : '☰';
      }
    }

    function openDemoModal(prefillIndustry) {
      const modal = document.getElementById('vanni-demo-modal');
      if (modal) {
        modal.style.display = 'flex';
        if (prefillIndustry) {
          const select = document.getElementById('demo-industry');
          if (select) select.value = prefillIndustry;
        }
      }
    }

    function closeDemoModal() {
      const modal = document.getElementById('vanni-demo-modal');
      if (modal) modal.style.display = 'none';
      setTimeout(() => {
        const formContent = document.getElementById('demo-modal-form-content');
        const successContent = document.getElementById('demo-modal-success-content');
        if (formContent) formContent.style.display = 'block';
        if (successContent) successContent.style.display = 'none';
      }, 300);
    }

    async function handleDemoSubmit(e) {
      e.preventDefault();
      const btn = document.getElementById('btn-submit-demo');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Sending request...';
      }

      const phone = document.getElementById('demo-phone').value;
      const name = document.getElementById('demo-name').value;
      const industry = document.getElementById('demo-industry').value;
      let called = false;

      try {
        const res = await fetch('/api/calls/outbound-inception', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            targetPhone: phone,
            businessName: name,
            industry: industry === 'healthcare' || industry === 'dental' ? 'HEALTHCARE_HOSPITAL' : 'REAL_ESTATE',
            directorName: name
          })
        });
        called = res.ok;
      } catch (err) {
        called = false;
      }

      document.getElementById('demo-modal-form-content').style.display = 'none';
      const success = document.getElementById('demo-modal-success-content');
      if (success) {
        success.style.display = 'block';
        const title = success.querySelector('h4');
        const body = success.querySelector('p');
        if (called) {
          if (title) title.textContent = 'Demo call queued';
          if (body) body.textContent = 'VANNI is placing a call to your number now. Keep the phone nearby.';
        } else {
          if (title) title.textContent = 'Request received';
          if (body) body.textContent = 'We saved your number. A founder will call you to run the live Kannada demo. This is not an automatic dial yet.';
        }
      }
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Request Live Call →';
      }
    }
  </script>
  `;
}

export { renderHead, renderNavigation, renderFooter, renderConversionModal, WEB_DIR };
