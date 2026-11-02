/**
 * CP Spinners - Admin Script
 *
 * Handles backend settings UI behavior, spinner selection, category tabs,
 * live preview updates, reduced-motion preview state, accessibility
 * announcements, and admin notice relocation.
 *
 * @package CP_Spinners
 */

(function ($) {
	'use strict';

	/**
	 * CP Spinners Admin Controller.
	 *
	 * The admin script manages interactive settings UI controls, category filters,
	 * and live preview rendering. Visual preview states combine CSS classes with
	 * dynamic CSS custom properties on preview elements so administrators see
	 * live size and color updates in real time.
	 *
	 * @since 1.0.0
	 */
	var CPSpinnersAdmin = {

		/**
		 * Localized spinner map.
		 *
		 * @since 1.0.0
		 *
		 * @type {Object}
		 */
		spinnersMap: {},

		/**
		 * Localized screen-reader strings.
		 *
		 * @since 1.1.4
		 *
		 * @type {Object}
		 */
		i18n: {},

		/**
		 * Whether the user prefers reduced motion.
		 *
		 * @since 1.1.4
		 *
		 * @type {boolean}
		 */
		reducedMotion: false,

		/**
		 * Timer for notice relocation debouncing.
		 *
		 * @since 1.1.4
		 *
		 * @type {number|null}
		 */
		relocationTimer: null,

		/**
		 * Cached DOM elements.
		 *
		 * @since 1.0.0
		 */
		$overlay: null,
		$spinnerWrap: null,
		$gridContainer: null,
		$preview: null,
		$tabs: null,
		$cards: null,
		$form: null,

		/**
		 * Initialize the admin controller.
		 *
		 * @since 1.0.0
		 *
		 * @return {void}
		 */
		init: function () {
			var adminData = this.getAdminData();

			if ( ! adminData) {
				return;
			}

			this.spinnersMap = this.isPlainObject( adminData.spinnersMap ) ? adminData.spinnersMap : {};
			this.i18n        = this.isPlainObject( adminData.i18n ) ? adminData.i18n : {};

			this.reducedMotion = this.getReducedMotionPreference();

			this.cacheElements();

			// Initialize notice relocation before requiring preview elements, ensuring
			// layout protection runs even if the UI DOM is partially missing.
			this.initNoticeRelocation();
			this.initNavTabs();

			if ( ! this.$overlay.length || ! this.$spinnerWrap.length || ! this.$gridContainer.length) {
				return;
			}

			this.initColorPickers();
			this.bindEvents();
			this.restoreTabState();
			this.updateAllRangeValues();
			this.updatePreview();
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 1: Setup
		|--------------------------------------------------------------------------
		*/

		/**
		 * Retrieve admin configuration from the page.
		 *
		 * The preferred source is the hidden JSON textarea rendered by PHP so the
		 * plugin can avoid inline JavaScript while still passing translated strings
		 * and sanitized spinner markup to this external script. A window-level
		 * fallback remains for backwards compatibility with older installs.
		 *
		 * @since 1.1.4
		 *
		 * @return {Object|null}
		 */
		getAdminData: function () {
			var dataNode = document.getElementById( 'acls-admin-data' );
			var rawData;

			if (dataNode) {
				rawData = dataNode.value || dataNode.textContent || '';

				if (rawData) {
					try {
						return JSON.parse( rawData );
					} catch (error) {
						return null;
					}
				}
			}

			if (typeof window.cpsAdmin !== 'undefined' && this.isPlainObject( window.cpsAdmin )) {
				return window.cpsAdmin;
			}

			return null;
		},

		/**
		 * Cache frequently used DOM elements.
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		cacheElements: function () {
			this.$overlay       = $( '#acls-preview-overlay' );
			this.$spinnerWrap   = $( '#acls-preview-spinner' );
			this.$gridContainer = $( '#acls-spinners-grid' );
			this.$preview       = $( '#acls-live-preview' );
			this.$tabs          = $( '.acls-cat-tab' );
			this.$cards         = $( '.acls-spinner-card' );
			this.$form          = $( '#acls-settings-form' );
		},

		/**
		 * Refresh cached card references.
		 *
		 * Useful if future admin UI filters inject or replace spinner cards.
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		refreshCards: function () {
			this.$cards = $( '.acls-spinner-card' );
		},

		/**
		 * Initialize WordPress color pickers.
		 *
		 * @since 1.0.0
		 *
		 * @return {void}
		 */
		initColorPickers: function () {
			var self = this;

			if (typeof $.fn.wpColorPicker !== 'function') {
				return;
			}

			$( '.acls-color-picker' ).wpColorPicker(
				{
					change: function () {
						window.setTimeout(
							function () {
								self.updatePreview();
							},
							50
						);
					},
					clear: function () {
						window.setTimeout(
							function () {
								self.updatePreview();
							},
							50
						);
					}
				}
			);
		},

		/**
		 * Bind UI events.
		 *
		 * @since 1.0.0
		 *
		 * @return {void}
		 */
		bindEvents: function () {
			var self = this;

			$( '.acls-range' ).on(
				'input change',
				function () {
					self.updateRangeValue( $( this ) );
					self.updatePreview();
				}
			);

			$( '.acls-color-picker' ).on(
				'input change',
				function () {
					self.updatePreview();
				}
			);

			$( '.acls-toggle input[type="checkbox"]' ).on(
				'change',
				function () {
					self.handleToggleChange( $( this ) );
				}
			);

			this.$tabs.on(
				'click',
				function () {
					self.handleTabChange( $( this ), true );
				}
			);

			this.$tabs.on(
				'keydown',
				function (event) {
					self.handleTabKeydown( event, $( this ) );
				}
			);

			// Top-level navigation tabs
			$( document ).on(
				'click',
				'.acls-nav-tab-wrapper .nav-tab, .acls-switch-tab-btn',
				function (event) {
					var tabKey = $( this ).attr( 'data-tab' );
					if (tabKey) {
						event.preventDefault();
						self.switchNavTab( tabKey, true );
					}
				}
			);

			$( window ).on(
				'popstate',
				function () {
					self.syncNavTabFromUrl();
				}
			);

			this.$gridContainer.on(
				'click',
				'.acls-spinner-card',
				function () {
					self.handleCardSelection( $( this ), true );
				}
			);

			this.$gridContainer.on(
				'keydown',
				'.acls-spinner-card',
				function (event) {
					self.handleCardKeydown( event, $( this ) );
				}
			);

			this.$gridContainer.on(
				'change',
				'input[name="cps_spinner_style"]',
				function () {
					var $card = $( this ).closest( '.acls-spinner-card' );

					if ($card.length) {
						self.handleCardSelection( $card, true );
					}
				}
			);

			if (this.$form.length) {
				this.$form.on(
					'submit',
					function () {
						self.handleFormSubmit();
					}
				);
			}
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 2: Range and Field Helpers
		|--------------------------------------------------------------------------
		*/

		/**
		 * Update all visible range value text nodes.
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		updateAllRangeValues: function () {
			var self = this;

			$( '.acls-range' ).each(
				function () {
					self.updateRangeValue( $( this ) );
				}
			);
		},

		/**
		 * Update visible range value text.
		 *
		 * @since 1.0.0
		 *
		 * @param {jQuery} $input Range input.
		 * @return {void}
		 */
		updateRangeValue: function ($input) {
			var $wrap = $input.closest( '.acls-range-wrap' );
			var value = this.getIntegerValue( $input, 0 );
			var id    = String( $input.attr( 'id' ) || '' );
			var unit  = 'px';

			if ( ! $wrap.length) {
				return;
			}

			if (id === 'cps_overlay_opacity') {
				unit = '%';
			}

			if (id === 'cps_min_display_time' || id === 'cps_fade_out_speed') {
				unit = 'ms';
			}

			$wrap.find( '.acls-range-value' ).text( value + unit );
		},

		/**
		 * Handle toggle field changes.
		 *
		 * @since 1.1.4
		 *
		 * @param {jQuery} $input Checkbox input.
		 * @return {void}
		 */
		handleToggleChange: function ($input) {
			var label = $.trim( $input.closest( '.acls-field-row' ).find( '.acls-field-label' ).first().text() );
			var state = $input.is( ':checked' ) ? this.getString( 'enabled', 'enabled' ) : this.getString( 'disabled', 'disabled' );

			if (label) {
				this.speak( label + ' ' + state + '.' );
			}
		},

		/**
		 * Handle settings form submit.
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		handleFormSubmit: function () {
			this.speak( this.getString( 'savingSettings', 'Saving settings.' ) );
		},

		/**
		 * Get a safe color from an input.
		 *
		 * This does not attempt to transform the color into CSS. It validates
		 * the field defensively so preview classes can be updated safely.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} id       Input ID.
		 * @param {string} fallback Fallback color.
		 * @return {string}
		 */
		getColorValue: function (id, fallback) {
			var $input = $( '#' + id );
			var value  = String( $input.val() || '' ).trim();

			if (this.isValidHexColor( value ) || this.isValidRgbaColor( value )) {
				return value;
			}

			return fallback;
		},

		/**
		 * Get a safe integer from a field.
		 *
		 * @since 1.1.4
		 *
		 * @param {jQuery} $input   Input element.
		 * @param {number} fallback Fallback value.
		 * @return {number}
		 */
		getIntegerValue: function ($input, fallback) {
			var value = parseInt( $input.val(), 10 );

			if (Number.isNaN( value )) {
				return fallback;
			}

			return value;
		},

		/**
		 * Clamp a number into a min/max range.
		 *
		 * @since 1.1.4
		 *
		 * @param {number|string} value Number to clamp.
		 * @param {number} min   Minimum.
		 * @param {number} max   Maximum.
		 * @return {number}
		 */
		clamp: function (value, min, max) {
			value = parseInt( value, 10 );

			if (Number.isNaN( value )) {
				value = min;
			}

			return Math.max( min, Math.min( max, value ) );
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 3: Tabs
		|--------------------------------------------------------------------------
		*/

		/**
		 * Restore active category tab from session storage.
		 *
		 * @since 1.0.0
		 *
		 * @return {void}
		 */
		restoreTabState: function () {
			var savedTab = this.getSessionItem( 'cpsActiveTab' );

			if ( ! savedTab) {
				return;
			}

			if ( ! this.isSafeCategory( savedTab )) {
				return;
			}

			var $tab = this.$tabs.filter( '[data-category="' + savedTab + '"]' );

			if ($tab.length) {
				this.handleTabChange( $tab, false );
			}
		},

		/**
		 * Handle category tab keyboard navigation.
		 *
		 * @since 1.1.4
		 *
		 * @param {Event}  event Keydown event.
		 * @param {jQuery} $tab  Current tab.
		 * @return {void}
		 */
		handleTabKeydown: function (event, $tab) {
			var key       = event.key;
			var $visible  = this.$tabs;
			var current   = $visible.index( $tab );
			var nextIndex = current;

			if (key === 'Enter' || key === ' ') {
				event.preventDefault();
				this.handleTabChange( $tab, true );
				return;
			}

			if (key === 'ArrowRight' || key === 'ArrowDown') {
				event.preventDefault();
				nextIndex = current + 1 >= $visible.length ? 0 : current + 1;
			} else if (key === 'ArrowLeft' || key === 'ArrowUp') {
				event.preventDefault();
				nextIndex = current - 1 < 0 ? $visible.length - 1 : current - 1;
			} else if (key === 'Home') {
				event.preventDefault();
				nextIndex = 0;
			} else if (key === 'End') {
				event.preventDefault();
				nextIndex = $visible.length - 1;
			} else {
				return;
			}

			$visible.eq( nextIndex ).focus();
			this.handleTabChange( $visible.eq( nextIndex ), true );
		},

		/**
		 * Change active category tab and filter spinner cards.
		 *
		 * @since 1.0.0
		 *
		 * @param {jQuery} $tab     Selected tab.
		 * @param {boolean} announce Whether to announce the change.
		 * @return {void}
		 */
		handleTabChange: function ($tab, announce) {
			var category = String( $tab.data( 'category' ) || 'all' );

			if ( ! this.isSafeCategory( category )) {
				category = 'all';
			}

			this.$tabs
				.removeClass( 'active' )
				.attr( 'aria-selected', 'false' )
				.attr( 'tabindex', '-1' );

			$tab
				.addClass( 'active' )
				.attr( 'aria-selected', 'true' )
				.attr( 'tabindex', '0' );

			this.setSessionItem( 'cpsActiveTab', category );
			this.filterCardsByCategory( category );
			this.ensureVisibleSelectedCard( category );

			if (this.$gridContainer && this.$gridContainer.length) {
				this.$gridContainer.scrollTop( 0 );
			}

			if (announce) {
				this.speak( this.getString( 'filteredByCategory', 'Filtered spinners by category:' ) + ' ' + $.trim( $tab.text() ) );
			}
		},

		/**
		 * Filter spinner cards by category using CSS classes.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} category Category slug.
		 * @return {void}
		 */
		filterCardsByCategory: function (category) {
			this.refreshCards();

			this.$cards.each(
				function () {
					var $card        = $( this );
					var cardCategory = String( $card.data( 'category' ) || '' );
					var isVisible    = category === 'all' || cardCategory === category;

					$card
					.toggleClass( 'acls-hidden-card', ! isVisible )
					.attr( 'aria-hidden', isVisible ? 'false' : 'true' )
					.attr( 'tabindex', isVisible ? '0' : '-1' );

					$card.find( 'input[type="radio"]' ).prop( 'disabled', ! isVisible );
				}
			);
		},

		/**
		 * Initialize top-level section navigation tabs.
		 *
		 * @since 1.1.6
		 *
		 * @return {void}
		 */
		initNavTabs: function () {
			this.syncNavTabFromUrl();
		},

		/**
		 * Synchronize active top-level tab based on current URL parameter or hash.
		 *
		 * @since 1.1.6
		 *
		 * @return {void}
		 */
		syncNavTabFromUrl: function () {
			var activeTab = 'settings';

			try {
				var urlParams = new URLSearchParams( window.location.search );
				var tabParam  = urlParams.get( 'tab' );
				if (tabParam) {
					activeTab = this.normalizeNavTabKey( tabParam );
				}
			} catch (e) {
			}

			if (window.location.hash) {
				var hashTab = window.location.hash.replace( /^#(tab-)?/, '' );
				if (hashTab) {
					activeTab = this.normalizeNavTabKey( hashTab );
				}
			}

			this.switchNavTab( activeTab, false );
		},

		/**
		 * Normalize tab key to valid registered tab.
		 *
		 * @since 1.1.6
		 *
		 * @param {string} key Raw tab key.
		 * @return {string}
		 */
		normalizeNavTabKey: function (key) {
			key = String( key || '' ).toLowerCase().trim();
			if (key === 'docs') {
				return 'documentation';
			}
			if (key === 'status') {
				return 'diagnostics';
			}
			if (['settings', 'documentation', 'diagnostics'].indexOf( key ) !== -1) {
				return key;
			}
			return 'settings';
		},

		/**
		 * Switch the active top-level tab pane and navigation link.
		 *
		 * @since 1.1.6
		 *
		 * @param {string}  tabKey    Target tab key.
		 * @param {boolean} updateUrl Whether to update history state.
		 * @return {void}
		 */
		switchNavTab: function (tabKey, updateUrl) {
			tabKey = this.normalizeNavTabKey( tabKey );

			var $targetTab  = $( '.acls-nav-tab-wrapper .nav-tab[data-tab="' + tabKey + '"]' );
			var $targetPane = $( '#acls-tab-pane-' + tabKey );

			if ( ! $targetPane.length) {
				return;
			}

			$( '.acls-nav-tab-wrapper .nav-tab' ).removeClass( 'nav-tab-active' ).removeAttr( 'aria-current' );
			$targetTab.addClass( 'nav-tab-active' ).attr( 'aria-current', 'page' );

			$( '.acls-tab-pane' ).removeClass( 'acls-tab-active' );
			$targetPane.addClass( 'acls-tab-active' );

			$( '#acls-current-tab' ).val( tabKey );

			if (updateUrl && window.history && window.history.replaceState) {
				try {
					var url = new URL( window.location.href );
					url.searchParams.set( 'tab', tabKey );
					window.history.replaceState( { tab: tabKey }, '', url.toString() );
				} catch (e) {
				}
			}
		},

		/**
		 * Ensure there is always one usable selected spinner in the visible group.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} category Category slug.
		 * @return {void}
		 */
		ensureVisibleSelectedCard: function (category) {
			var $selected = this.$cards.filter( '.selected' ).not( '.acls-hidden-card' );

			if ($selected.length || category === 'all') {
				return;
			}

			var $firstVisible = this.$cards.not( '.acls-hidden-card' ).first();

			if ($firstVisible.length) {
				this.handleCardSelection( $firstVisible, false );
			}
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 4: Spinner Selection
		|--------------------------------------------------------------------------
		*/

		/**
		 * Handle spinner card keyboard navigation.
		 *
		 * @since 1.1.4
		 *
		 * @param {Event}  event Keydown event.
		 * @param {jQuery} $card Current card.
		 * @return {void}
		 */
		handleCardKeydown: function (event, $card) {
			var key = event.key;

			if (key === 'Enter' || key === ' ') {
				event.preventDefault();
				this.handleCardSelection( $card, true );
				return;
			}

			if (
				key !== 'ArrowRight' &&
				key !== 'ArrowDown' &&
				key !== 'ArrowLeft' &&
				key !== 'ArrowUp' &&
				key !== 'Home' &&
				key !== 'End'
			) {
				return;
			}

			event.preventDefault();

			var $visibleCards = this.$cards.not( '.acls-hidden-card' );
			var currentIndex  = $visibleCards.index( $card );
			var nextIndex     = currentIndex;

			if ( ! $visibleCards.length) {
				return;
			}

			if (currentIndex < 0) {
				nextIndex = 0;
			} else if (key === 'ArrowRight' || key === 'ArrowDown') {
				nextIndex = currentIndex + 1 >= $visibleCards.length ? 0 : currentIndex + 1;
			} else if (key === 'ArrowLeft' || key === 'ArrowUp') {
				nextIndex = currentIndex - 1 < 0 ? $visibleCards.length - 1 : currentIndex - 1;
			} else if (key === 'Home') {
				nextIndex = 0;
			} else if (key === 'End') {
				nextIndex = $visibleCards.length - 1;
			}

			$visibleCards.eq( nextIndex ).focus();
		},

		/**
		 * Select a spinner card.
		 *
		 * @since 1.0.0
		 *
		 * @param {jQuery} $card    Selected card.
		 * @param {boolean} announce Whether to announce the selection.
		 * @return {void}
		 */
		handleCardSelection: function ($card, announce) {
			var $radio = $card.find( 'input[type="radio"]' );
			var key    = this.sanitizeKey( String( $radio.val() || '' ) );

			if ($card.hasClass( 'acls-hidden-card' ) || $radio.prop( 'disabled' )) {
				return;
			}

			if ( ! this.isValidSpinnerKey( key )) {
				this.speak( this.getString( 'invalidSpinnerStyle', 'Invalid spinner style selected.' ) );
				return;
			}

			this.refreshCards();

			this.$cards
				.removeClass( 'selected' )
				.attr( 'aria-checked', 'false' );

			$card
				.addClass( 'selected' )
				.attr( 'aria-checked', 'true' );

			$radio.prop( 'checked', true );

			this.updatePreview();

			if (announce) {
				this.speak(
					this.getString( 'selectedSpinner', 'Selected spinner style' ) +
					': ' +
					$.trim( $card.find( '.acls-spinner-name' ).text() )
				);
			}
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 5: Preview Rendering
		|--------------------------------------------------------------------------
		*/

		/**
		 * Update the live preview.
		 *
		 * Runtime styling is intentionally avoided. This method updates preview
		 * state classes and replaces spinner markup only from the localized,
		 * PHP-sanitized spinner registry.
		 *
		 * @since 1.0.0
		 *
		 * @return {void}
		 */
		updatePreview: function () {
			var style          = this.getSelectedSpinnerKey();
			var size           = this.clamp( $( '#cps_spinner_size' ).val(), 16, 240 );
			var overlayOpacity = this.clamp( $( '#cps_overlay_opacity' ).val(), 0, 100 );
			var blur           = this.clamp( $( '#cps_overlay_blur' ).val(), 0, 30 );
			var primaryColor   = this.getColorValue( 'cps_spinner_color', '#4f46e5' );
			var secondaryColor = this.getColorValue( 'cps_spinner_secondary', '#e0e7ff' );
			var overlayColor   = this.getColorValue( 'cps_overlay_color', '#ffffff' );

			if ( ! this.isValidSpinnerKey( style )) {
				style = 'ring';
			}

			this.updatePreviewStateClasses( size, overlayOpacity, blur );
			this.updatePreviewDataAttributes( primaryColor, secondaryColor, overlayColor );
			this.updatePreviewStyles( primaryColor, secondaryColor, overlayColor, overlayOpacity, size );
			this.renderSpinnerPreview( style );

			// Update interactive preview stats.
			$( '#acls-stat-size' ).text( size + 'px' );
			$( '#acls-stat-opacity' ).text( overlayOpacity + '%' );
			$( '#acls-stat-blur' ).text( blur + 'px' );

			// Update active style text in system status diagnostic card.
			var styleLabel = ( this.spinnersMap[style] && this.spinnersMap[style].label ) ? this.spinnersMap[style].label : style;
			$( '#acls-diag-active-style' ).text( styleLabel );

			if (this.reducedMotion) {
				this.$preview.addClass( 'acls-prefers-reduced-motion' );
			} else {
				this.$preview.removeClass( 'acls-prefers-reduced-motion' );
			}
		},

		/**
		 * Update preview classes for size, opacity, and blur.
		 *
		 * @since 1.1.4
		 *
		 * @param {number} size           Spinner size.
		 * @param {number} overlayOpacity Overlay opacity.
		 * @param {number} blur           Overlay blur.
		 * @return {void}
		 */
		updatePreviewStateClasses: function (size, overlayOpacity, blur) {
			this.removeClassPrefix( this.$preview, 'acls-preview-size-' );
			this.removeClassPrefix( this.$preview, 'acls-preview-opacity-' );
			this.removeClassPrefix( this.$preview, 'acls-preview-blur-' );

			this.$preview
				.addClass( this.getSizeClass( size ) )
				.addClass( this.getOpacityClass( overlayOpacity ) )
				.addClass( this.getBlurClass( blur ) );
		},

		/**
		 * Update non-style data attributes for defensive/debug state.
		 *
		 * These are not used for styling directly. They help future CSS or
		 * generated stylesheet integrations inspect the selected preview state.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} primaryColor   Primary color.
		 * @param {string} secondaryColor Secondary color.
		 * @param {string} overlayColor   Overlay color.
		 * @return {void}
		 */
		updatePreviewDataAttributes: function (primaryColor, secondaryColor, overlayColor) {
			this.$preview
				.attr( 'data-primary-color', primaryColor )
				.attr( 'data-secondary-color', secondaryColor )
				.attr( 'data-overlay-color', overlayColor );
		},

		/**
		 * Update dynamic styles on the preview elements directly.
		 *
		 * @since 1.1.5
		 *
		 * @param {string} primaryColor   Primary spinner color.
		 * @param {string} secondaryColor Secondary spinner color.
		 * @param {string} overlayColor   Overlay background color.
		 * @param {number} overlayOpacity Overlay opacity percentage.
		 * @param {number} size           Spinner size in pixels.
		 * @return {void}
		 */
		updatePreviewStyles: function (primaryColor, secondaryColor, overlayColor, overlayOpacity, size) {
			if (this.$overlay && this.$overlay.length) {
				this.$overlay.css( 'background-color', this.getOverlayBackground( overlayColor, overlayOpacity ) );
			}

			if (this.$spinnerWrap && this.$spinnerWrap.length) {
				var wrapEl = this.$spinnerWrap[0];
				wrapEl.style.setProperty( '--acls-color', primaryColor );
				wrapEl.style.setProperty( '--cps-color', primaryColor );
				wrapEl.style.setProperty( '--acls-secondary', secondaryColor );
				wrapEl.style.setProperty( '--cps-secondary', secondaryColor );
				wrapEl.style.setProperty( '--acls-size', size + 'px' );
				wrapEl.style.setProperty( '--cps-size', size + 'px' );
			}
		},

		/**
		 * Render spinner preview from sanitized localized HTML.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} style Spinner key.
		 * @return {void}
		 */
		renderSpinnerPreview: function (style) {
			var spinner = this.spinnersMap[style];
			var nodes;

			if ( ! this.isPlainObject( spinner ) || typeof spinner.html !== 'string') {
				return;
			}

			nodes = $.parseHTML( spinner.html, document, false );

			if ( ! nodes || this.containsBlockedMarkup( nodes )) {
				return;
			}

			this.$spinnerWrap.empty();

			/*
			 * Spinner HTML is sanitized server-side through the narrow spinner
			 * allowlist before localization. It is inserted here only after the
			 * selected key is validated against the localized spinner map.
			 */
			this.$spinnerWrap.append( nodes );
		},

		/**
		 * Determine whether parsed preview nodes contain blocked markup.
		 *
		 * @since 1.1.4
		 *
		 * @param {Array} nodes Parsed HTML nodes.
		 * @return {boolean}
		 */
		containsBlockedMarkup: function (nodes) {
			var blockedSelector = 'script, iframe, object, embed, link, meta, style';
			var blocked         = false;

			$.each(
				nodes,
				function (index, node) {
					if ( ! node || ! node.nodeType) {
						return;
					}

					if (node.nodeType === 1) {
						if ($( node ).is( blockedSelector ) || $( node ).find( blockedSelector ).length) {
							blocked = true;
							return false;
						}
					}
				}
			);

			return blocked;
		},

		/**
		 * Get selected spinner key.
		 *
		 * @since 1.1.4
		 *
		 * @return {string}
		 */
		getSelectedSpinnerKey: function () {
			var key = String( $( 'input[name="cps_spinner_style"]:checked' ).val() || 'ring' );

			return this.sanitizeKey( key );
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 6: Preview State Class Helpers
		|--------------------------------------------------------------------------
		*/

		/**
		 * Get preview size class.
		 *
		 * @since 1.1.4
		 *
		 * @param {number} size Spinner size.
		 * @return {string}
		 */
		getSizeClass: function (size) {
			if (size <= 32) {
				return 'acls-preview-size-xs';
			}

			if (size <= 56) {
				return 'acls-preview-size-sm';
			}

			if (size <= 88) {
				return 'acls-preview-size-md';
			}

			if (size <= 128) {
				return 'acls-preview-size-lg';
			}

			return 'acls-preview-size-xl';
		},

		/**
		 * Get preview opacity class.
		 *
		 * @since 1.1.4
		 *
		 * @param {number} opacity Overlay opacity.
		 * @return {string}
		 */
		getOpacityClass: function (opacity) {
			if (opacity <= 20) {
				return 'acls-preview-opacity-20';
			}

			if (opacity <= 40) {
				return 'acls-preview-opacity-40';
			}

			if (opacity <= 60) {
				return 'acls-preview-opacity-60';
			}

			if (opacity <= 80) {
				return 'acls-preview-opacity-80';
			}

			return 'acls-preview-opacity-100';
		},

		/**
		 * Get preview blur class.
		 *
		 * @since 1.1.4
		 *
		 * @param {number} blur Overlay blur.
		 * @return {string}
		 */
		getBlurClass: function (blur) {
			if (blur <= 0) {
				return 'acls-preview-blur-0';
			}

			if (blur <= 5) {
				return 'acls-preview-blur-sm';
			}

			if (blur <= 15) {
				return 'acls-preview-blur-md';
			}

			return 'acls-preview-blur-lg';
		},

		/**
		 * Remove classes by prefix.
		 *
		 * @since 1.1.4
		 *
		 * @param {jQuery} $element Element.
		 * @param {string} prefix   Class prefix.
		 * @return {void}
		 */
		removeClassPrefix: function ($element, prefix) {
			var classes = String( $element.attr( 'class' ) || '' ).split( /\s+/ );
			var remove  = [];

			classes.forEach(
				function (className) {
					if (className.indexOf( prefix ) === 0) {
						remove.push( className );
					}
				}
			);

			if (remove.length) {
				$element.removeClass( remove.join( ' ' ) );
			}
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 7: Validation Helpers
		|--------------------------------------------------------------------------
		*/

		/**
		 * Validate spinner key exists in localized map.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} key Spinner key.
		 * @return {boolean}
		 */
		isValidSpinnerKey: function (key) {
			key = this.sanitizeKey( key );

			return ! ! (
				key &&
				Object.prototype.hasOwnProperty.call( this.spinnersMap, key ) &&
				this.isPlainObject( this.spinnersMap[key] )
			);
		},

		/**
		 * Sanitize a key similarly to WordPress sanitize_key().
		 *
		 * @since 1.1.4
		 *
		 * @param {string} key Raw key.
		 * @return {string}
		 */
		sanitizeKey: function (key) {
			return String( key || '' )
				.toLowerCase()
				.replace( /[^a-z0-9_-]/g, '' );
		},

		/**
		 * Check whether a category slug is safe.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} category Category slug.
		 * @return {boolean}
		 */
		isSafeCategory: function (category) {
			return /^[a-z0-9_-]+$/.test( String( category || '' ) );
		},

		/**
		 * Validate hex color.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} value Color value.
		 * @return {boolean}
		 */
		isValidHexColor: function (value) {
			return /^#([a-f0-9]{3}|[a-f0-9]{6})$/i.test( String( value || '' ).trim() );
		},

		/**
		 * Validate rgba color with numeric ranges.
		 *
		 * @since 1.1.4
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
			var alpha = this.clamp( opacity, 0, 100 ) / 100;
			color     = String( color || '' ).trim();

			if (this.isValidRgbaColor( color )) {
				var match = color.match( /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*([0-9.]+)\s*\)$/i );
				if (match) {
					return 'rgba(' + parseInt( match[1], 10 ) + ', ' + parseInt( match[2], 10 ) + ', ' + parseInt( match[3], 10 ) + ', ' + alpha + ')';
				}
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

		/**
		 * Determine whether a value is a plain object.
		 *
		 * @since 1.1.4
		 *
		 * @param {*} value Value.
		 * @return {boolean}
		 */
		isPlainObject: function (value) {
			return ! ! value && Object.prototype.toString.call( value ) === '[object Object]';
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 8: Browser APIs and Accessibility
		|--------------------------------------------------------------------------
		*/

		/**
		 * Read session storage safely.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} key Storage key.
		 * @return {string}
		 */
		getSessionItem: function (key) {
			try {
				return window.sessionStorage.getItem( key ) || '';
			} catch (error) {
				return '';
			}
		},

		/**
		 * Write session storage safely.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} key   Storage key.
		 * @param {string} value Storage value.
		 * @return {void}
		 */
		setSessionItem: function (key, value) {
			try {
				window.sessionStorage.setItem( key, value );
			} catch (error) {
				this.speak( this.getString( 'storageUnavailable', 'Browser storage is unavailable.' ) );
			}
		},

		/**
		 * Get reduced-motion preference.
		 *
		 * @since 1.1.4
		 *
		 * @return {boolean}
		 */
		getReducedMotionPreference: function () {
			if ( ! window.matchMedia) {
				return false;
			}

			try {
				return window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
			} catch (error) {
				return false;
			}
		},

		/**
		 * Speak a message for screen readers when wp.a11y is available.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} message Message.
		 * @return {void}
		 */
		speak: function (message) {
			message = String( message || '' );

			if ( ! message) {
				return;
			}

			if (typeof wp !== 'undefined' && wp.a11y && typeof wp.a11y.speak === 'function') {
				wp.a11y.speak( message, 'polite' );
			}
		},

		/**
		 * Retrieve localized string.
		 *
		 * @since 1.1.4
		 *
		 * @param {string} key      String key.
		 * @param {string} fallback Fallback string.
		 * @return {string}
		 */
		getString: function (key, fallback) {
			if (this.i18n && typeof this.i18n[key] === 'string' && this.i18n[key]) {
				return this.i18n[key];
			}

			return fallback;
		},

		/*
		|--------------------------------------------------------------------------
		| SECTION 9: Admin Notice Relocation
		|--------------------------------------------------------------------------
		*/

		/**
		 * Initialize admin notice relocation.
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		initNoticeRelocation: function () {
			var self = this;

			this.moveNotices();
			this.watchNotices();

			// Catch late-injected notices commonly added by plugins via JS.
			window.setTimeout(
				function () {
					self.moveNotices(); },
				50
			);
			window.setTimeout(
				function () {
					self.moveNotices(); },
				250
			);
			window.setTimeout(
				function () {
					self.moveNotices(); },
				1000
			);
		},

		/**
		 * Retrieve or create the notice mount point.
		 *
		 * @since 1.1.4
		 *
		 * @param {HTMLElement} pluginWrap The main plugin wrapper.
		 * @return {HTMLElement}
		 */
		getNoticeMount: function (pluginWrap) {
			var noticeMount = document.getElementById( 'acls-admin-notice-mount' );

			if (noticeMount) {
				return noticeMount;
			}

			noticeMount           = document.createElement( 'div' );
			noticeMount.id        = 'acls-admin-notice-mount';
			noticeMount.className = 'wrap acls-admin-notice-mount';

			pluginWrap.parentNode.insertBefore( noticeMount, pluginWrap );

			return noticeMount;
		},

		/**
		 * Move errant notices into the safe mount point.
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		moveNotices: function () {
			var pluginWrap = document.querySelector( '.acls-wrap' );

			if ( ! pluginWrap || ! pluginWrap.parentNode) {
				return;
			}

			var notices = pluginWrap.querySelectorAll( '.notice, .updated, .error, .update-nag' );

			if ( ! notices.length) {
				return;
			}

			var noticeMount = this.getNoticeMount( pluginWrap );

			Array.prototype.forEach.call(
				notices,
				function (notice) {
					if ( ! notice || noticeMount.contains( notice )) {
						return;
					}

					if (notice.getAttribute( 'data-acls-relocated-notice' ) === '1') {
						return;
					}

					notice.setAttribute( 'data-acls-relocated-notice', '1' );
					notice.classList.add( 'acls-relocated-admin-notice' );
					noticeMount.appendChild( notice );
				}
			);
		},

		/**
		 * Schedule notice relocation (debounce).
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		scheduleNoticeRelocation: function () {
			var self = this;

			if (this.relocationTimer) {
				window.clearTimeout( this.relocationTimer );
			}

			this.relocationTimer = window.setTimeout(
				function () {
					self.moveNotices();
				},
				25
			);
		},

		/**
		 * Watch for DOM mutations to catch third-party injected notices.
		 *
		 * @since 1.1.4
		 *
		 * @return {void}
		 */
		watchNotices: function () {
			var self       = this;
			var pluginWrap = document.querySelector( '.acls-wrap' );

			if ( ! pluginWrap || typeof window.MutationObserver === 'undefined') {
				return;
			}

			var observer = new window.MutationObserver(
				function () {
					self.scheduleNoticeRelocation();
				}
			);

			observer.observe(
				pluginWrap,
				{
					childList: true,
					subtree: true
				}
			);
		}
	};

	$(
		function () {
			CPSpinnersAdmin.init();
		}
	);

})( jQuery );
