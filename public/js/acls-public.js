/**
 * CP Spinners - Public Script
 *
 * Handles frontend loading overlay behavior for internal navigation,
 * optional external navigation, optional form submissions, accessibility
 * state, reduced-motion preferences, WooCommerce AJAX cart compatibility,
 * AJAX/theme fallback cleanup, and safe spinner markup rendering.
 *
 * @package AeroSpin_CSS_Loading_Spinners
 */

(function (window, document) {
	'use strict';

	/*
	|--------------------------------------------------------------------------
	| SECTION 1: Startup Guards
	|--------------------------------------------------------------------------
	*/

	if (window.CP_Spinners_Public) {
		return;
	}

	/*
	|--------------------------------------------------------------------------
	| SECTION 2: Public Controller
	|--------------------------------------------------------------------------
	*/

	var CP_Spinners_Public = {

		/**
		 * Sanitized configuration.
		 *
		 * @type {Object}
		 */
		cfg: {},

		/**
		 * Overlay element.
		 *
		 * @type {HTMLElement|null}
		 */
		overlay: null,

		/**
		 * Spinner wrapper element.
		 *
		 * @type {HTMLElement|null}
		 */
		spinnerWrap: null,

		/**
		 * Timestamp for the last show action.
		 *
		 * @type {number}
		 */
		showTime: 0,

		/**
		 * Timer IDs that should be cleared before new state changes.
		 *
		 * @type {Array}
		 */
		timers: [],

		/**
		 * Whether the visitor prefers reduced motion.
		 *
		 * @type {boolean}
		 */
		reducedMotion: false,

		/**
		 * Maximum time the overlay may remain visible without a page unload.
		 *
		 * This is a safety net for AJAX/page-builder/theme interceptions.
		 *
		 * @type {number}
		 */
		navigationFallbackDelay: 12000,

		/**
		 * Initialize the public controller.
		 *
		 * @return {void}
		 */
		init: function () {
			if (this.isInIframe()) {
				return;
			}

			this.cfg           = this.normalizeConfig( this.getConfigData() );
			this.reducedMotion = this.prefersReducedMotion();

			this.overlay = this.buildOverlay();

			if ( ! this.overlay) {
				return;
			}

			this.bindEvents();
		},

		/**
		 * Read server-rendered JSON configuration without inline executable JavaScript.
		 *
		 * @return {Object} Parsed configuration, or an empty object.
		 */
		getConfigData: function () {
			var configElement = document.getElementById( 'acls-script-config' ) || document.getElementById( 'cps-script-config' );
			var configJson;

			if ( ! configElement) {
				return {};
			}

			configJson = configElement.getAttribute( 'data-acls-config' ) || configElement.getAttribute( 'data-cps-config' ) || '';

			try {
				return JSON.parse( configJson );
			} catch (error) {
				return {};
			}
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 3: Configuration
		|--------------------------------------------------------------------------
		*/

		/**
		 * Normalize localized configuration defensively.
		 *
		 * @param {Object} raw Raw localized config.
		 * @return {Object}
		 */
		normalizeConfig: function (raw) {
			raw = this.isPlainObject( raw ) ? raw : {};

			return {
				spinnerStyle: this.sanitizeKey( raw.spinnerStyle || 'ring' ),
				spinnerColor: this.sanitizeColor( raw.spinnerColor, '#4f46e5' ),
				spinnerSecondary: this.sanitizeColor( raw.spinnerSecondary, '#e0e7ff' ),
				spinnerSize: this.clampInt( raw.spinnerSize, 16, 240, 60 ),
				overlayColor: this.sanitizeColor( raw.overlayColor, '#ffffff' ),
				overlayOpacity: this.clampInt( raw.overlayOpacity, 0, 100, 85 ),
				overlayBlur: this.clampInt( raw.overlayBlur, 0, 30, 0 ),
				zIndex: this.clampInt( raw.zIndex, 1, 2147483647, 99999 ),
				fadeOutSpeed: this.clampInt( raw.fadeOutSpeed, 0, 5000, 400 ),
				showOnExternal: ! ! raw.showOnExternal,
				showOnAdminBar: ! ! raw.showOnAdminBar,
				showOnForms: ! ! raw.showOnForms,
				excludeSelectors: this.sanitizeMultiline( raw.excludeSelectors || '' ),
				excludePages: this.sanitizeMultiline( raw.excludePages || '' ),
				minDisplayTime: this.clampInt( raw.minDisplayTime, 0, 10000, 0 ),
				spinnerHtml: typeof raw.spinnerHtml === 'string' ? raw.spinnerHtml : '',
				i18n: this.isPlainObject( raw.i18n ) ? raw.i18n : {}
			};
		},

		/**
		 * Determine whether a value is a plain object.
		 *
		 * @param {*} value Value to test.
		 * @return {boolean}
		 */
		isPlainObject: function (value) {
			return ! ! value && Object.prototype.toString.call( value ) === '[object Object]';
		},

		/**
		 * Sanitize a WordPress-style key.
		 *
		 * @param {*} value Raw key.
		 * @return {string}
		 */
		sanitizeKey: function (value) {
			return String( value || '' )
				.toLowerCase()
				.replace( /[^a-z0-9_-]/g, '' );
		},

		/**
		 * Clamp a value to an integer range.
		 *
		 * @param {*} value Raw value.
		 * @param {number} min Minimum.
		 * @param {number} max Maximum.
		 * @param {number} fallback Fallback.
		 * @return {number}
		 */
		clampInt: function (value, min, max, fallback) {
			var parsed = parseInt( value, 10 );

			if (Number.isNaN( parsed )) {
				parsed = fallback;
			}

			return Math.max( min, Math.min( max, parsed ) );
		},

		/**
		 * Sanitize multiline config strings.
		 *
		 * @param {*} value Raw value.
		 * @return {string}
		 */
		sanitizeMultiline: function (value) {
			return String( value || '' )
				.replace( /\0/g, '' )
				.replace( /\r\n/g, '\n' )
				.replace( /\r/g, '\n' )
				.trim();
		},

		/**
		 * Validate and sanitize color values.
		 *
		 * @param {*} value Raw color.
		 * @param {string} fallback Fallback color.
		 * @return {string}
		 */
		sanitizeColor: function (value, fallback) {
			value = String( value || '' ).trim();

			if (this.isValidHexColor( value ) || this.isValidRgbaColor( value )) {
				return value;
			}

			return fallback;
		},

		/**
		 * Validate hex color.
		 *
		 * @param {string} value Color value.
		 * @return {boolean}
		 */
		isValidHexColor: function (value) {
			return /^#([a-f0-9]{3}|[a-f0-9]{6})$/i.test( String( value || '' ).trim() );
		},

		/**
		 * Validate rgba color with numeric range checks.
		 *
		 * @param {string} value Color value.
		 * @return {boolean}
		 */
		isValidRgbaColor: function (value) {
			var match = String( value || '' ).trim().match( /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+)\s*\)$/i );

			if ( ! match) {
				return false;
			}

			var red   = parseInt( match[1], 10 );
			var green = parseInt( match[2], 10 );
			var blue  = parseInt( match[3], 10 );
			var alpha = parseFloat( match[4] );

			return (
				red >= 0 &&
				red <= 255 &&
				green >= 0 &&
				green <= 255 &&
				blue >= 0 &&
				blue <= 255 &&
				alpha >= 0 &&
				alpha <= 1
			);
		},

		/**
		 * Convert color hex or rgba with opacity percentage to CSS rgba.
		 *
		 * @since 1.1.5
		 *
		 * @param {string} color   Color hex or rgba.
		 * @param {number} opacity Opacity percentage (0-100).
		 * @return {string}
		 */
		getOverlayBackground: function (color, opacity) {
			var alpha = this.clampInt( opacity, 0, 100, 85 ) / 100;
			color     = String( color || '' ).trim();

			if (this.isValidRgbaColor( color )) {
				return color;
			}

			if (this.isValidHexColor( color )) {
				var cleanHex = color.replace( '#', '' );
				if (cleanHex.length === 3) {
					cleanHex = cleanHex.charAt( 0 ) + cleanHex.charAt( 0 ) +
								cleanHex.charAt( 1 ) + cleanHex.charAt( 1 ) +
								cleanHex.charAt( 2 ) + cleanHex.charAt( 2 );
				}
				var r = parseInt( cleanHex.substring( 0, 2 ), 16 );
				var g = parseInt( cleanHex.substring( 2, 4 ), 16 );
				var b = parseInt( cleanHex.substring( 4, 6 ), 16 );

				return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
			}

			return 'rgba(255, 255, 255, ' + alpha + ')';
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 4: Overlay Construction
		|--------------------------------------------------------------------------
		*/

		/**
		 * Build and inject the overlay.
		 *
		 * @return {HTMLElement|null}
		 */
		buildOverlay: function () {
			var existingOverlay = document.getElementById( 'acls-overlay' ) || document.getElementById( 'cps-overlay' );

			if (existingOverlay) {
				this.spinnerWrap = existingOverlay.querySelector( '.acls-spinner-wrap' ) || existingOverlay.querySelector( '.cps-spinner-wrap' );
				return existingOverlay;
			}

			if ( ! document.body) {
				return null;
			}

			var overlay = document.createElement( 'div' );

			overlay.id        = 'acls-overlay';
			overlay.className = this.getOverlayClassName();
			overlay.setAttribute( 'role', 'status' );
			overlay.setAttribute( 'aria-live', 'polite' );
			overlay.setAttribute( 'aria-atomic', 'true' );
			overlay.setAttribute( 'aria-hidden', 'true' );
			var wrap       = document.createElement( 'div' );
			wrap.className = this.getSpinnerWrapClassName();

			this.appendSpinnerMarkup( wrap, this.cfg.spinnerHtml );

			var loadingText         = document.createElement( 'span' );
			loadingText.className   = 'screen-reader-text';
			loadingText.textContent = this.cfg.i18n.loading || 'Loading';

			overlay.appendChild( wrap );
			overlay.appendChild( loadingText );
			document.body.appendChild( overlay );

			this.spinnerWrap = wrap;

			return overlay;
		},

		/**
		 * Get overlay class names.
		 *
		 * @return {string}
		 */
		getOverlayClassName: function () {
			var classes = [
				'acls-overlay',
				'cps-overlay',
				'acls-hidden',
				'cps-hidden',
				this.getOpacityClass( this.cfg.overlayOpacity ),
				this.getBlurClass( this.cfg.overlayBlur ),
				this.getFadeClass( this.cfg.fadeOutSpeed ),
				this.getZIndexClass( this.cfg.zIndex )
			];

			if (this.reducedMotion) {
				classes.push( 'acls-reduced-motion' );
				classes.push( 'cps-reduced-motion' );
			}

			return classes.join( ' ' );
		},

		/**
		 * Get spinner wrapper class names.
		 *
		 * @return {string}
		 */
		getSpinnerWrapClassName: function () {
			return [
				'acls-spinner-wrap',
				'cps-spinner-wrap',
				this.getSizeClass( this.cfg.spinnerSize ),
				this.getColorClass( this.cfg.spinnerColor, 'primary' ),
				this.getColorClass( this.cfg.spinnerSecondary, 'secondary' )
			].join( ' ' );
		},

		/**
		 * Append server-sanitized spinner markup without assigning directly to innerHTML.
		 *
		 * The markup is sanitized in PHP through the narrow spinner allowlist before
		 * localization. This parser keeps script execution disabled.
		 *
		 * @param {HTMLElement} target Target element.
		 * @param {string} html Server-sanitized markup.
		 * @return {void}
		 */
		appendSpinnerMarkup: function (target, html) {
			if ( ! target || typeof html !== 'string' || ! html.trim()) {
				return;
			}

			var template       = document.createElement( 'template' );
			template.innerHTML = html.trim();

			var blocked = template.content.querySelectorAll( 'script, iframe, object, embed, link, meta, style' );

			if (blocked.length) {
				return;
			}

			target.appendChild( template.content.cloneNode( true ) );
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 5: Class Mapping
		|--------------------------------------------------------------------------
		*/

		/**
		 * Get spinner size class.
		 *
		 * @param {number} size Spinner size.
		 * @return {string}
		 */
		getSizeClass: function (size) {
			if (size <= 32) {
				return 'acls-size-xs';
			}

			if (size <= 56) {
				return 'acls-size-sm';
			}

			if (size <= 88) {
				return 'acls-size-md';
			}

			if (size <= 128) {
				return 'acls-size-lg';
			}

			return 'acls-size-xl';
		},

		/**
		 * Get overlay opacity class.
		 *
		 * @param {number} opacity Overlay opacity.
		 * @return {string}
		 */
		getOpacityClass: function (opacity) {
			if (opacity <= 20) {
				return 'acls-opacity-20';
			}

			if (opacity <= 40) {
				return 'acls-opacity-40';
			}

			if (opacity <= 60) {
				return 'acls-opacity-60';
			}

			if (opacity <= 80) {
				return 'acls-opacity-80';
			}

			return 'acls-opacity-100';
		},

		/**
		 * Get blur class.
		 *
		 * @param {number} blur Overlay blur.
		 * @return {string}
		 */
		getBlurClass: function (blur) {
			if (blur <= 0) {
				return 'acls-blur-0';
			}

			if (blur <= 5) {
				return 'acls-blur-sm';
			}

			if (blur <= 15) {
				return 'acls-blur-md';
			}

			return 'acls-blur-lg';
		},

		/**
		 * Get fade speed class.
		 *
		 * @param {number} speed Fade speed.
		 * @return {string}
		 */
		getFadeClass: function (speed) {
			if (speed <= 150) {
				return 'acls-fade-fast';
			}

			if (speed <= 600) {
				return 'acls-fade-normal';
			}

			return 'acls-fade-slow';
		},

		/**
		 * Get z-index class.
		 *
		 * @param {number} zIndex Z-index value.
		 * @return {string}
		 */
		getZIndexClass: function (zIndex) {
			if (zIndex >= 1000000) {
				return 'acls-z-max';
			}

			if (zIndex >= 100000) {
				return 'acls-z-high';
			}

			return 'acls-z-normal';
		},

		/**
		 * Get color class for common saved colors.
		 *
		 * This keeps runtime style writes out of the browser. Exact custom colors
		 * will need generated external CSS in a future stylesheet feature.
		 *
		 * @param {string} color Color value.
		 * @param {string} role Color role.
		 * @return {string}
		 */
		getColorClass: function (color, role) {
			var prefix     = role === 'secondary' ? 'cps-secondary' : 'cps-primary';
			var normalized = String( color || '' ).toLowerCase();

			if (normalized === '#3858e9' || normalized === '#4f46e5') {
				return prefix + '-indigo';
			}

			if (normalized === '#e0e7ff' || normalized === '#dbe3ff') {
				return prefix + '-soft-indigo';
			}

			if (normalized === '#ffffff') {
				return prefix + '-white';
			}

			if (normalized === '#000000') {
				return prefix + '-black';
			}

			return prefix + '-default';
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 6: Visibility Controls
		|--------------------------------------------------------------------------
		*/

		/**
		 * Show the overlay.
		 *
		 * @return {void}
		 */
		showOverlay: function () {
			if ( ! this.overlay) {
				return;
			}

			this.clearTimers();

			this.overlay.classList.remove( 'acls-hidden',
				'cps-hidden', 'cps-hiding' );
			this.overlay.classList.add( 'cps-visible' );
			this.overlay.setAttribute( 'aria-hidden', 'false' );

			if (document.body) {
				document.body.setAttribute( 'aria-busy', 'true' );
			}

			this.showTime = Date.now();
			this.startNavigationFallbackTimer();

			if (typeof window.CustomEvent === 'function') {
				document.dispatchEvent( new CustomEvent( 'acls:shown' ) );
				document.dispatchEvent( new CustomEvent( 'pure_css_spinners:shown' ) );
			}
		},

		/**
		 * Hide the overlay while respecting minimum display time.
		 *
		 * @return {void}
		 */
		hideOverlay: function () {
			var self = this;

			if ( ! this.overlay) {
				this.clearBusyState();
				return;
			}

			var elapsed = Date.now() - this.showTime;
			var delay   = Math.max( 0, this.cfg.minDisplayTime - elapsed );

			this.clearTimers();

			this.timers.push(
				window.setTimeout(
					function () {
						self.overlay.classList.add( 'cps-hiding' );
						self.overlay.classList.remove( 'cps-visible' );
						self.overlay.setAttribute( 'aria-hidden', 'true' );
						self.clearBusyState();

						self.timers.push(
							window.setTimeout(
								function () {
									self.overlay.classList.add( 'acls-hidden', 'cps-hidden' );
									self.overlay.classList.remove( 'cps-hiding' );

									if (typeof window.CustomEvent === 'function') {
										document.dispatchEvent( new CustomEvent( 'acls:hidden' ) );
									document.dispatchEvent( new CustomEvent( 'pure_css_spinners:hidden' ) );
									}
								},
								self.reducedMotion ? 0 : self.cfg.fadeOutSpeed
							)
						);
					},
					delay
				)
			);
		},

		/**
		 * Force-hide the overlay immediately.
		 *
		 * Useful after AJAX actions where no page navigation occurs.
		 *
		 * @return {void}
		 */
		forceHideOverlay: function () {
			if ( ! this.overlay) {
				this.clearBusyState();
				return;
			}

			this.clearTimers();

			this.overlay.classList.add( 'acls-hidden', 'cps-hidden' );
			this.overlay.classList.remove( 'cps-visible', 'cps-hiding' );
			this.overlay.setAttribute( 'aria-hidden', 'true' );

			this.clearBusyState();

			if (typeof window.CustomEvent === 'function') {
				document.dispatchEvent( new CustomEvent( 'acls:hidden' ) );
									document.dispatchEvent( new CustomEvent( 'pure_css_spinners:hidden' ) );
			}
		},

		/**
		 * Public API: show overlay.
		 *
		 * @return {void}
		 */
		show: function () {
			this.showOverlay();
		},

		/**
		 * Public API: hide overlay.
		 *
		 * @return {void}
		 */
		hide: function () {
			this.hideOverlay();
		},

		/**
		 * Start the no-navigation fallback timer.
		 *
		 * If a click looked like navigation but another script converted it into
		 * AJAX or prevented the unload, this timer clears the overlay.
		 *
		 * @return {void}
		 */
		startNavigationFallbackTimer: function () {
			var self = this;

			this.timers.push(
				window.setTimeout(
					function () {
						if (self.overlay && self.overlay.classList.contains( 'cps-visible' )) {
							self.forceHideOverlay();
						}
					},
					this.navigationFallbackDelay
				)
			);
		},

		/**
		 * Clear all active timers.
		 *
		 * @return {void}
		 */
		clearTimers: function () {
			var timerId;
			while ((timerId = this.timers.pop())) {
				window.clearTimeout( timerId );
			}
		},

		/**
		 * Remove global aria-busy state.
		 *
		 * @return {void}
		 */
		clearBusyState: function () {
			if (document.body) {
				document.body.removeAttribute( 'aria-busy' );
			}
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 7: Exclusions
		|--------------------------------------------------------------------------
		*/

		/**
		 * Get excluded selectors.
		 *
		 * @return {Array}
		 */
		getExcludeSelectors: function () {
			return this.splitLines( this.cfg.excludeSelectors );
		},

		/**
		 * Get excluded URL paths.
		 *
		 * @return {Array}
		 */
		getExcludePaths: function () {
			return this.splitLines( this.cfg.excludePages );
		},

		/**
		 * Split multiline text into trimmed rows.
		 *
		 * @param {string} raw Raw text.
		 * @return {Array}
		 */
		splitLines: function (raw) {
			if ( ! raw) {
				return [];
			}

			return String( raw )
				.split( '\n' )
				.map(
					function (line) {
						return line.trim();
					}
				)
				.filter( Boolean );
		},

		/**
		 * Check excluded path rules.
		 *
		 * @param {string} href Link URL.
		 * @return {boolean}
		 */
		isExcludedPath: function (href) {
			try {
				var url      = new URL( href, window.location.href );
				var path     = url.pathname || '/';
				var excluded = this.getExcludePaths();
				var rule;
				var rulePath;
				var i;

				// Normalize target path: ensure leading slash, strip trailing slashes unless root.
				path = '/' + path.replace( /^\/+/, '' );
				if (path !== '/') {
					path = path.replace( /\/+$/, '' );
				}

				var len = excluded.length;
				for (i = 0; i < len; i++) {
					rule = ( excluded[i] || '' ).trim();

					if ( ! rule) {
						continue;
					}

					// If the rule is an absolute URL with a host, verify host matches.
					if (rule.indexOf( '://' ) !== -1) {
						try {
							var ruleUrl = new URL( rule );
							if (ruleUrl.hostname.toLowerCase() !== url.hostname.toLowerCase()) {
								continue;
							}
							rulePath = ruleUrl.pathname || '/';
						} catch (ruleError) {
							continue;
						}
					} else {
						rulePath = rule;
					}

					// Normalize rule path: ensure leading slash, strip trailing slashes unless root.
					rulePath = '/' + rulePath.replace( /^\/+/, '' );
					if (rulePath !== '/') {
						rulePath = rulePath.replace( /\/+$/, '' );
					}

					// Exact match (e.g. /contact matches /contact/ and /contact).
					if (path === rulePath) {
						return true;
					}

					// Prefix path segment match (e.g. /shop matches /shop/cart, but NOT /shopping).
					if (rulePath !== '/' && path.indexOf( rulePath + '/' ) === 0) {
						return true;
					}
				}
			} catch (error) {
				return true;
			}

			return false;
		},

		/**
		 * Determine whether a link points to a different host.
		 *
		 * @param {string} href Link URL.
		 * @return {boolean}
		 */
		isExternalLink: function (href) {
			try {
				var url = new URL( href, window.location.href );

				return url.hostname !== window.location.hostname;
			} catch (error) {
				return false;
			}
		},

		/**
		 * Determine whether a link is a file/static asset.
		 *
		 * @param {string} href Link URL.
		 * @return {boolean}
		 */
		isFileLink: function (href) {
			try {
				var url  = new URL( href, window.location.href );
				var path = String( url.pathname || '' ).toLowerCase();
				var exts = [
					'.pdf',
					'.doc',
					'.docx',
					'.xls',
					'.xlsx',
					'.ppt',
					'.pptx',
					'.csv',
					'.zip',
					'.tar',
					'.gz',
					'.rar',
					'.7z',
					'.jpg',
					'.jpeg',
					'.png',
					'.gif',
					'.webp',
					'.svg',
					'.mp3',
					'.mp4',
					'.avi',
					'.mov',
					'.webm',
					'.xml',
					'.json'
				];

				return exts.some(
					function (ext) {
						return path.slice( -ext.length ) === ext;
					}
				);
			} catch (error) {
				return false;
			}
		},

		/**
		 * Determine whether a URL uses an ignored protocol.
		 *
		 * @param {string} href Link URL.
		 * @return {boolean}
		 */
		hasIgnoredProtocol: function (href) {
			var normalized = String( href || '' ).trim().toLowerCase();

			return (
				! normalized ||
				normalized === '#' ||
				normalized.indexOf( 'javascript:' ) === 0 ||
				normalized.indexOf( 'mailto:' ) === 0 ||
				normalized.indexOf( 'tel:' ) === 0 ||
				normalized.indexOf( 'sms:' ) === 0 ||
				normalized.indexOf( 'fax:' ) === 0 ||
				normalized.indexOf( 'blob:' ) === 0 ||
				normalized.indexOf( 'data:' ) === 0
			);
		},

		/**
		 * Determine whether a URL is only a same-page hash jump.
		 *
		 * @param {string} href Link URL.
		 * @return {boolean}
		 */
		isSamePageHash: function (href) {
			try {
				var url = new URL( href, window.location.href );

				return (
					( Boolean( url.hash ) || String( href || '' ).indexOf( '#' ) !== -1 ) &&
					url.origin === window.location.origin &&
					url.pathname === window.location.pathname &&
					url.search === window.location.search
				);
			} catch (error) {
				return false;
			}
		},

		/**
		 * Determine whether an element is a WooCommerce AJAX/cart action.
		 *
		 * WooCommerce add-to-cart buttons often use AJAX and do not navigate
		 * away from the current page. The spinner must not appear for those
		 * actions because there may be no full page load to clear it.
		 *
		 * @param {HTMLElement} element Element to inspect.
		 * @return {boolean}
		 */
		isWooCommerceAjaxAction: function (element) {
			if ( ! element || typeof element.closest !== 'function') {
				return false;
			}

			return ! ! element.closest(
				[
					'.add_to_cart_button',
					'.ajax_add_to_cart',
					'.single_add_to_cart_button',
					'.product_type_simple',
					'.product_type_variable',
					'.product_type_grouped',
					'.product_type_external',
					'.wc-block-components-product-button',
					'.wc-block-components-product-button__button',
					'.wp-block-button__link.add_to_cart_button',
					'.wc-block-cart-item__remove-link',
					'.woocommerce-remove-coupon',
					'.remove_from_cart_button',
					'.woocommerce-cart-form .button',
					'.woocommerce-mini-cart__buttons .button',
					'.woocommerce a.button.add_to_cart_button',
					'.woocommerce button[name="add-to-cart"]',
					'.woocommerce input[name="add-to-cart"]',
					'[data-product_id].add_to_cart_button',
					'[data-product_id].ajax_add_to_cart'
				].join( ',' )
			);
		},

		/**
		 * Determine whether a form is a WooCommerce cart/checkout/AJAX form.
		 *
		 * @param {HTMLFormElement} form Form element.
		 * @return {boolean}
		 */
		isWooCommerceFormAction: function (form) {
			if ( ! form || typeof form.closest !== 'function') {
				return false;
			}

			return ! ! form.closest(
				[
					'.woocommerce',
					'.woocommerce-cart-form',
					'.cart',
					'form.cart',
					'form.checkout',
					'form.woocommerce-cart-form',
					'form.woocommerce-checkout'
				].join( ',' )
			);
		},

		/**
		 * Determine whether a clicked link should be ignored.
		 *
		 * @param {HTMLElement} link Anchor element.
		 * @return {boolean}
		 */
		shouldIgnoreLink: function (link) {
			if ( ! link || typeof link.getAttribute !== 'function') {
				return true;
			}

			var href = link.getAttribute( 'href' ) || '';

			if (this.isWooCommerceAjaxAction( link )) {
				return true;
			}

			if (this.hasIgnoredProtocol( href ) || this.isSamePageHash( href )) {
				return true;
			}

			if (link.hasAttribute( 'download' )) {
				return true;
			}

			if (link.closest( '.no-acls-spinner, .no-acls, .no-pure-css-spinner, .no-cps-spinner, .no-clearpath-spinner, .no-aerospin-spinner, .no-aerospin' )) {
				return true;
			}

			if (String( link.target || '' ).toLowerCase() === '_blank') {
				return true;
			}

			if ( ! this.cfg.showOnAdminBar && link.closest( '#wpadminbar' )) {
				return true;
			}

			if (this.matchesExcludedSelector( link )) {
				return true;
			}

			if (this.isFileLink( href )) {
				return true;
			}

			if (this.isExternalLink( href ) && ! this.cfg.showOnExternal) {
				return true;
			}

			if (this.isExcludedPath( href )) {
				return true;
			}

			return false;
		},

		/**
		 * Check user-provided excluded selectors.
		 *
		 * @param {HTMLElement} element Anchor or form element.
		 * @return {boolean}
		 */
		matchesExcludedSelector: function (element) {
			if ( ! element || typeof element.closest !== 'function') {
				return false;
			}

			var excludeSelectors = this.getExcludeSelectors();
			var i;
			var len = excludeSelectors.length;

			for (i = 0; i < len; i++) {
				try {
					if (element.closest( excludeSelectors[i] )) {
						return true;
					}
				} catch (error) {
					continue;
				}
			}

			return false;
		},

		/**
		 * Determine whether a form submission should be ignored.
		 *
		 * @param {HTMLFormElement} form Form element.
		 * @return {boolean}
		 */
		shouldIgnoreForm: function (form) {
			if ( ! form || ! form.tagName || String( form.tagName ).toLowerCase() !== 'form') {
				return true;
			}

			if (form.closest( '.no-acls-spinner, .no-acls, .no-pure-css-spinner, .no-cps-spinner, .no-clearpath-spinner, .no-aerospin-spinner, .no-aerospin' ) || form.classList.contains( 'no-acls-spinner' ) || form.classList.contains( 'no-acls' ) || form.classList.contains( 'no-pure-css-spinner' ) || form.classList.contains( 'no-clearpath-spinner' ) || form.classList.contains( 'no-cps-spinner' ) || form.classList.contains( 'no-aerospin-spinner' ) || form.classList.contains( 'no-aerospin' )) {
				return true;
			}

			var target = String( form.getAttribute( 'target' ) || form.target || '' ).toLowerCase();
			if (target === '_blank') {
				return true;
			}

			if (this.isWooCommerceFormAction( form )) {
				return true;
			}

			if ( ! this.cfg.showOnAdminBar && form.closest( '#wpadminbar' )) {
				return true;
			}

			if (this.matchesExcludedSelector( form )) {
				return true;
			}

			var action = form.getAttribute( 'action' ) || '';

			if (this.hasIgnoredProtocol( action ) || this.isSamePageHash( action )) {
				return true;
			}

			if (this.isFileLink( action )) {
				return true;
			}

			if (this.isExternalLink( action ) && ! this.cfg.showOnExternal) {
				return true;
			}

			if (this.isExcludedPath( action )) {
				return true;
			}

			if (typeof form.checkValidity === 'function' && ! form.checkValidity()) {
				return true;
			}

			return false;
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 8: Events
		|--------------------------------------------------------------------------
		*/

		/**
		 * Bind browser, document, WooCommerce, and AJAX cleanup events.
		 *
		 * @return {void}
		 */
		bindEvents: function () {
			document.addEventListener( 'click', this.handleLinkClick.bind( this ), false );
			document.addEventListener( 'visibilitychange', this.handleVisibilityChange.bind( this ) );

			if (this.cfg.showOnForms) {
				document.addEventListener( 'submit', this.handleFormSubmit.bind( this ), false );
				document.addEventListener( 'invalid', this.forceHideOverlay.bind( this ), true );
			}

			window.addEventListener( 'load', this.handleWindowLoad.bind( this ) );
			window.addEventListener( 'pageshow', this.handlePageShow.bind( this ) );
			window.addEventListener( 'pagehide', this.handlePageHide.bind( this ) );
			window.addEventListener( 'beforeunload', this.handleBeforeUnload.bind( this ) );

			this.bindWooCommerceEvents();
			this.bindCustomCleanupEvents();
		},

		/**
		 * Bind WooCommerce AJAX/cart events.
		 *
		 * WooCommerce commonly triggers jQuery events on document.body. Native
		 * listeners are also registered as a fallback for themes/extensions that
		 * dispatch CustomEvent instances.
		 *
		 * @return {void}
		 */
		bindWooCommerceEvents: function () {
			var self   = this;
			var events = [
				'adding_to_cart',
				'added_to_cart',
				'removed_from_cart',
				'updated_cart_totals',
				'updated_wc_div',
				'wc_fragments_loaded',
				'wc_fragments_refreshed',
				'wc_cart_button_updated',
				'checkout_error',
				'applied_coupon',
				'removed_coupon',
				'wc_fragments_ajax_error'
			];

			if ( ! document.body) {
				return;
			}

			events.forEach(
				function (eventName) {
					document.body.addEventListener(
						eventName,
						function () {
							self.forceHideOverlay();
						}
					);
				}
			);

			if (window.jQuery && window.jQuery.fn && typeof window.jQuery.fn.on === 'function') {
				window.jQuery( document.body ).on(
					events.join( ' ' ),
					function () {
						self.forceHideOverlay();
					}
				);
			}

			if (window.jQuery && window.jQuery( document ).ajaxComplete) {
				window.jQuery( document ).ajaxComplete(
					function (event, xhr, settings) {
						var url = settings && settings.url ? String( settings.url ) : '';

						if (
						url.indexOf( 'wc-ajax=' ) !== -1 ||
						url.indexOf( 'add_to_cart' ) !== -1 ||
						url.indexOf( 'remove_from_cart' ) !== -1 ||
						url.indexOf( 'get_refreshed_fragments' ) !== -1 ||
						url.indexOf( 'update_order_review' ) !== -1
						) {
							self.forceHideOverlay();
						}
					}
				);
			}
		},

		/**
		 * Bind custom cleanup events for themes, page builders, and AJAX systems.
		 *
		 * Support is maintained for both legacy (cps:) and modern (cp_spinners:)
		 * event namespaces to ensure compatibility with all add-ons.
		 *
		 * @return {void}
		 */
		bindCustomCleanupEvents: function () {
			var self = this;
			var hide = function () {
				self.forceHideOverlay();
			};

			var customEvents = [
				'acls:hide',
				'acls:hideOverlay',
				'acls_css_loading_spinners:hide',
				'aerospin:hide',
				'aerospin:hideOverlay',
				'aerospin_css_loading_spinners:hide',
				'aerospin_css_loading_spinners:hideOverlay',
				'aerospin_css_loading_spinners:ajaxComplete',
				'cps:hide',
				'cps:hideOverlay',
				'cps:ajaxComplete',
				'cp_spinners:hide',
				'cp_spinners:hideOverlay',
				'cp_spinners:ajaxComplete'
			];

			customEvents.forEach(
				function (eventName) {
					document.addEventListener( eventName, hide );
					window.addEventListener( eventName, hide );
				}
			);

			if (window.jQuery && window.jQuery.fn && typeof window.jQuery.fn.on === 'function') {
				window.jQuery( document ).on( customEvents.join( ' ' ), hide );
				window.jQuery( window ).on( customEvents.join( ' ' ), hide );
			}
		},

		/**
		 * Handle delegated link clicks.
		 *
		 * @param {Event} event Click event.
		 * @return {void}
		 */
		handleLinkClick: function (event) {
			if (
				event.defaultPrevented ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey ||
				event.altKey ||
				(typeof event.button === 'number' && event.button !== 0)
			) {
				return;
			}

			var target = event.target;

			if ( ! target || typeof target.closest !== 'function') {
				return;
			}

			if (this.isWooCommerceAjaxAction( target )) {
				this.forceHideOverlay();
				return;
			}

			var link = target.closest( 'a[href]' );

			if ( ! link || this.shouldIgnoreLink( link )) {
				return;
			}

			// Defer overlay display to ensure no other event handler prevented default navigation.
			var self = this;
			window.setTimeout(
				function () {
					if ( ! event.defaultPrevented ) {
						self.showOverlay();
					}
				},
				0
			);
		},

		/**
		 * Optionally handle form submissions.
		 *
		 * @param {Event} event Submit event.
		 * @return {void}
		 */
		handleFormSubmit: function (event) {
			if (event.defaultPrevented) {
				return;
			}

			var form = event.target;

			if (this.shouldIgnoreForm( form )) {
				return;
			}

			// Defer overlay display to ensure validation and downstream submit handlers didn't prevent submit.
			var self = this;
			window.setTimeout(
				function () {
					if ( ! event.defaultPrevented ) {
						self.showOverlay();
					}
				},
				0
			);
		},

		/**
		 * Handle window load event.
		 *
		 * Guarantees that any lingering overlay from outgoing navigation is
		 * safely dismissed when the page finishes loading.
		 *
		 * @return {void}
		 */
		handleWindowLoad: function () {
			this.forceHideOverlay();
		},

		/**
		 * Handle BFCache and navigation page show.
		 *
		 * @param {PageTransitionEvent} event Pageshow event.
		 * @return {void}
		 */
		handlePageShow: function () {
			this.forceHideOverlay();
		},

		/**
		 * Handle pagehide.
		 *
		 * @return {void}
		 */
		handlePageHide: function () {
			this.hideOverlay();
		},

		/**
		 * Handle beforeunload as a cleanup safeguard.
		 *
		 * @return {void}
		 */
		handleBeforeUnload: function () {
			this.clearTimers();
			this.clearBusyState();
		},

		/**
		 * Hide overlay when returning to a visible tab.
		 *
		 * @return {void}
		 */
		handleVisibilityChange: function () {
			if (document.visibilityState === 'visible') {
				this.forceHideOverlay();
			}
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 9: Environment Helpers
		|--------------------------------------------------------------------------
		*/

		/**
		 * Detect iframe context safely.
		 *
		 * @return {boolean}
		 */
		isInIframe: function () {
			try {
				return window.self !== window.top;
			} catch (error) {
				return true;
			}
		},

		/**
		 * Detect reduced-motion preference safely.
		 *
		 * @return {boolean}
		 */
		prefersReducedMotion: function () {
			if ( ! window.matchMedia) {
				return false;
			}

			try {
				return window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
			} catch (error) {
				return false;
			}
		}
	};

	/*
	|--------------------------------------------------------------------------
	| SECTION 10: Public API and Initialization
	|--------------------------------------------------------------------------
	*/

	window.ACLS                                = CP_Spinners_Public;
	window.ACLS_Public                         = CP_Spinners_Public;
	window.AeroSpin_CSS_Loading_Spinners        = CP_Spinners_Public;
	window.AeroSpin_CSS_Loading_Spinners_Public = CP_Spinners_Public;
	window.AreoSpin_Css_Loading_Spinners        = CP_Spinners_Public;
	window.AreoSpin_Css_Loading_Spinners_Public = CP_Spinners_Public;
	window.Pure_CSS_Spinners_Public             = CP_Spinners_Public;
	window.Pure_CSS_Spinners                    = CP_Spinners_Public;
	window.WPClearPath_Spinners                 = CP_Spinners_Public;
	window.ClearPath_Spinners                   = CP_Spinners_Public;
	window.CP_Spinners_Public                   = CP_Spinners_Public;
	window.CP_Spinners                          = CP_Spinners_Public;

	if (document.readyState === 'loading') {
		document.addEventListener(
			'DOMContentLoaded',
			function () {
				CP_Spinners_Public.init();
			}
		);
	} else {
		CP_Spinners_Public.init();
	}

})( window, document );
