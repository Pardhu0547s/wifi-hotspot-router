import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {removeSource} from '../lib/utils.js';
import {ClientsSection} from './clientsSection.js';
import {QrCodeSection} from './qrCodeSection.js';

const ICON_NAME = 'network-wireless-hotspot-symbolic';
const POLL_SECONDS = 3;

export const HotspotTopBarButton = GObject.registerClass(
class HotspotTopBarButton extends PanelMenu.Button {
    constructor(extension, hotspotToggle) {
        super(0.5, 'Wi-Fi Hotspot Router', false);

        this._extension = extension;
        this._toggle = hotspotToggle;
        this._settings = extension.getSettings();
        this._syncingSwitch = false;
        this._pollId = 0;

        this._icon = new St.Icon({
            icon_name: ICON_NAME,
            style_class: 'system-status-icon',
        });
        this.add_child(this._icon);

        this._buildMenu();

        this._checkedChangedId = this._toggle.connect(
            'notify::checked',
            () => this.syncState()
        );
        this._subtitleChangedId = this._toggle.connect(
            'notify::subtitle',
            () => this._updateHeaderLabel()
        );
        this._settingsChangedId = this._settings.connect(
            'changed',
            () => this._onSettingsChanged()
        );
        this._menuOpenStateId = this.menu.connect(
            'open-state-changed',
            (_menu, isOpen) => this._onMenuOpenChanged(isOpen)
        );

        this.syncState();
    }

    destroy() {
        this._pollId = removeSource(this._pollId);

        if (this._toggle) {
            if (this._checkedChangedId) {
                this._toggle.disconnect(this._checkedChangedId);
                this._checkedChangedId = 0;
            }
            if (this._subtitleChangedId) {
                this._toggle.disconnect(this._subtitleChangedId);
                this._subtitleChangedId = 0;
            }
            this._toggle = null;
        }

        if (this._settings && this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = 0;
        }
        this._settings = null;

        if (this.menu && this._menuOpenStateId) {
            this.menu.disconnect(this._menuOpenStateId);
            this._menuOpenStateId = 0;
        }

        this._clients?.destroy();
        this._clients = null;
        this._qr?.destroy();
        this._qr = null;
        this._extension = null;

        super.destroy();
    }

    syncState() {
        const showTopBar = this._settings?.get_boolean('show-topbar-icon') ?? true;
        const active = Boolean(this._toggle?.checked);
        const shouldShow = showTopBar && active;

        if (!shouldShow && this.menu?.isOpen)
            this.menu.close();

        this.visible = shouldShow;
        if (this.container)
            this.container.visible = shouldShow;

        this._syncingSwitch = true;
        if (this._hotspotSwitch && this._hotspotSwitch.state !== active)
            this._hotspotSwitch.setToggleState(active);
        if (this._topBarSwitch && this._topBarSwitch.state !== showTopBar)
            this._topBarSwitch.setToggleState(showTopBar);
        this._syncingSwitch = false;

        this._updateHeaderLabel();
        if (this.menu?.isOpen)
            this._syncSections();
    }

    _buildMenu() {
        const scrollItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'hotspot-scrollview hotspot-topbar-menu',
        });
        scrollItem.y_expand = true;

        const scrollView = new St.ScrollView({
            style_class: 'vfade hotspot-scrollview',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            x_expand: true,
            y_expand: true,
        });

        const content = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_expand: true,
        });

        this._hotspotSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Wi-Fi Hotspot',
            Boolean(this._toggle?.checked)
        );
        this._hotspotSwitch.connect('toggled', (_item, state) => {
            if (this._syncingSwitch)
                return;
            if (!state)
                this.menu.close();
            this._toggle?.setActive(state);
        });
        content.add_child(this._hotspotSwitch);
        content.add_child(new PopupMenu.PopupSeparatorMenuItem());

        this._qr = new QrCodeSection(
            content,
            this._toggle.runner,
            () => this._toggle.reloadConfig()
        );
        this._clients = new ClientsSection(content, {
            runner: this._toggle.runner,
            menu: this.menu,
            isActive: () => Boolean(this._toggle?.checked),
        });

        content.add_child(new PopupMenu.PopupSeparatorMenuItem());

        this._topBarSwitch = new PopupMenu.PopupSwitchMenuItem(
            'Show in Top Bar',
            this._settings?.get_boolean('show-topbar-icon') ?? true
        );
        this._topBarSwitch.connect('toggled', (_item, state) => {
            if (this._syncingSwitch)
                return;
            if (!state)
                this.menu.close();
            this._settings?.set_boolean('show-topbar-icon', state);
        });
        content.add_child(this._topBarSwitch);

        const settingsItem = new PopupMenu.PopupMenuItem('Extension Settings');
        settingsItem.connect('activate', () => {
            this.menu.close();
            this._extension?.openPreferences();
        });
        content.add_child(settingsItem);

        scrollView.set_child(content);
        scrollItem.add_child(scrollView);
        this.menu.addMenuItem(scrollItem);
    }

    _updateHeaderLabel() {
        if (!this._hotspotSwitch || !this._toggle)
            return;

        const ssid = this._toggle.config?.ssid || 'Hotspot';
        const sub = this._toggle.subtitle;
        const suffix = sub && sub !== 'Off' ? ` (${sub})` : '';
        this._hotspotSwitch.label.text = `${ssid}${suffix}`;
    }

    _syncSections(forceQrRefresh = false) {
        const active = Boolean(this._toggle?.checked);
        this._qr?.sync(active, forceQrRefresh);
        this._clients?.sync(active);
    }

    _onMenuOpenChanged(isOpen) {
        this._pollId = removeSource(this._pollId);

        if (!isOpen)
            return;

        this._toggle?.reloadConfig();
        this._updateHeaderLabel();
        this._syncSections(true);

        this._pollId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, POLL_SECONDS, () => {
            if (!this.menu?.isOpen || !this._toggle?.checked)
                return GLib.SOURCE_CONTINUE;
            this._clients?.refresh();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _onSettingsChanged() {
        this._toggle?.reloadConfig();
        this.syncState();
        if (this.menu?.isOpen && this._toggle?.checked && this._qr?.isShown)
            this._qr.refresh(true);
    }
});
