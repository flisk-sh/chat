# brew tap flisk-sh/chat https://github.com/flisk-sh/chat
# brew trust flisk-sh/chat
# brew install --cask flisk-chat
cask "flisk-chat" do
  version :latest
  sha256 :no_check

  url "https://github.com/flisk-sh/chat/releases/latest/download/Flisk-Chat-macOS.dmg"
  name "Flisk Chat"
  desc "Flisk Chat for the Mac"
  homepage "https://github.com/flisk-sh/chat"

  app "Flisk Chat.app"

  # We pay Apple no signing fee: without this the Mac stops the app at its first opening.
  postflight do
    system_command "/usr/bin/xattr", args: ["-dr", "com.apple.quarantine", "#{appdir}/Flisk Chat.app"], sudo: false
  end
end
