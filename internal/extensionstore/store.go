// Package extensionstore joins lightweight companion status with read-only
// media tool observations without opening the media queue on reads.
package extensionstore

import (
	"context"
	"errors"

	"github.com/shreyam1008/ProtoPeek/internal/communitytools"
	"github.com/shreyam1008/ProtoPeek/internal/managedtools"
	"github.com/shreyam1008/ProtoPeek/internal/media"
	"github.com/shreyam1008/ProtoPeek/internal/transfer"
)

var mediaIDs = []string{"yt-dlp", "gallery-dl", "deno", "ffmpeg"}

// IDs lists managed companions without checking files or starting a manager.
func IDs() []string {
	ids := append([]string{"aria2", "cloudflared"}, mediaIDs...)
	return append(ids, communitytools.IDs()...)
}

func IsKnown(id string) bool {
	return id == "aria2" || id == "cloudflared" || IsMedia(id) || communitytools.IsKnown(id)
}

func communityTool(tool communitytools.Tool) managedtools.Tool {
	return managedtools.Tool{ID: tool.ID, Status: tool.Status, Version: tool.Version, InstallBytes: tool.InstallBytes, CanInstall: tool.CanInstall, CanRemove: tool.CanRemove, Message: tool.Message, SourceURL: tool.SourceURL, Path: tool.Path, RecoveryPath: tool.RecoveryPath}
}

func mediaTool(t media.ManagedTool) managedtools.Tool {
	return managedtools.Tool{ID: t.ID, Status: t.Status, Version: t.Version, InstallBytes: t.InstallBytes, Helpers: t.Helpers, CanInstall: t.CanInstall, CanRemove: t.CanRemove, Message: t.Message, SourceURL: t.SourceURL}
}

func IsMedia(id string) bool {
	for _, known := range mediaIDs {
		if id == known {
			return true
		}
	}
	return false
}

func Status(manager *managedtools.Manager, id string) (managedtools.Tool, error) {
	if communitytools.IsKnown(id) {
		community, err := communitytools.New()
		if err != nil {
			return managedtools.Tool{}, err
		}
		tool, err := community.Status(id)
		return communityTool(tool), err
	}
	if !IsMedia(id) {
		tool, err := manager.Status(id)
		if err == nil {
			tool.Message += remnantsFor(id, tool.Version)
		}
		return tool, err
	}
	t, err := media.InspectManaged(id)
	tool := mediaTool(t)
	if err == nil {
		tool.Message += remnantsFor(id, tool.Version)
	}
	return tool, err
}

func Inventory(manager *managedtools.Manager) managedtools.Inventory {
	inventory := manager.Inventory()
	for i := range inventory.Tools {
		inventory.Tools[i].Message += remnantsFor(inventory.Tools[i].ID, inventory.Tools[i].Version)
	}
	for _, id := range mediaIDs {
		tool, _ := Status(manager, id)
		inventory.Tools = append(inventory.Tools, tool)
	}
	return withCommunity(inventory)
}

// Library skips scans for abandoned staging files and full verification of
// large binaries. The media factory must stay dormant until an explicit action.
func Library(manager *managedtools.Manager, service *media.Service, mediaEnabled bool) managedtools.Inventory {
	out := manager.Library()
	if mediaEnabled {
		out.Tools = append(out.Tools, MediaInventory(service).Tools...)
	} else {
		for _, id := range mediaIDs {
			out.Tools = append(out.Tools, managedtools.Tool{ID: id, Status: "unavailable", Message: "Media downloads are disabled on this host."})
		}
	}
	return withCommunity(out)
}

// MediaInventory refreshes related helpers together without exposing jobs or
// the user's download directory to the library.
func MediaInventory(service *media.Service) managedtools.Inventory {
	out := managedtools.Inventory{SchemaVersion: 1}
	for _, tool := range media.InspectTools(service, mediaIDs) {
		out.Tools = append(out.Tools, mediaTool(tool))
	}
	return out
}

func withCommunity(inventory managedtools.Inventory) managedtools.Inventory {
	community, err := communitytools.New()
	if err != nil {
		for _, id := range communitytools.IDs() {
			inventory.Tools = append(inventory.Tools, managedtools.Tool{ID: id, Status: "unavailable", Message: "Managed tool storage is unavailable."})
		}
	} else {
		for _, tool := range community.Inventory() {
			inventory.Tools = append(inventory.Tools, communityTool(tool))
		}
	}
	return inventory
}

// Mutations must hold the same process-wide media queue lock as the UI. A CLI
// cannot modify tools while another ProtoPeek instance owns that queue.
func Mutate(ctx context.Context, manager *managedtools.Manager, action, id string) (managedtools.Tool, error) {
	if err := ctx.Err(); err != nil {
		return managedtools.Tool{}, err
	}
	if action != "install" && action != "remove" {
		return managedtools.Tool{}, errors.New("unknown companion action")
	}
	if communitytools.IsKnown(id) {
		community, err := communitytools.New()
		if err != nil {
			return managedtools.Tool{}, err
		}
		var tool communitytools.Tool
		if action == "install" {
			tool, err = community.Install(ctx, id)
		} else {
			tool, err = community.Remove(id)
		}
		return communityTool(tool), err
	}
	if !IsMedia(id) {
		if action == "install" {
			return manager.Install(ctx, id)
		}
		return manager.Remove(id)
	}
	observed, err := media.InspectManaged(id)
	if err != nil || observed.Status == "unavailable" {
		return managedtools.Tool{}, managedtools.ErrUnavailable
	}
	if observed.Status == "invalid" {
		return managedtools.Tool{}, managedtools.ErrInvalid
	}
	err = media.ChangeCompanion(ctx, action, id)
	if errors.Is(err, transfer.ErrLockHeld) {
		return managedtools.Tool{}, managedtools.ErrBusy
	}
	if errors.Is(err, media.ErrInstallUnsupported) {
		return managedtools.Tool{}, managedtools.ErrStorageUnsupported
	}
	if errors.Is(err, media.ErrRemoveBusy) {
		return managedtools.Tool{}, managedtools.ErrBusy
	}
	if errors.Is(err, media.ErrRemoveInvalid) || errors.Is(err, media.ErrInstallUnsafe) {
		return managedtools.Tool{}, managedtools.ErrInvalid
	}
	if err != nil {
		return managedtools.Tool{}, err
	}
	return Status(manager, id)
}
