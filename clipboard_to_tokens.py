#!/usr/bin/env python3

import time
import re
import os
import sys
from pathlib import Path

try:
    import pyperclip
except ImportError:
    print("❌ Error: pyperclip library not found!")
    print("📦 Install it with: pip install pyperclip")
    sys.exit(1)

"""
Clipboard Monitor Script for Tokens (Python Version)

This script monitors your clipboard and automatically adds any new content
to the tokens.txt file. Much more efficient than the JavaScript version!

Usage: python clipboard_to_tokens.py
Press Ctrl+C to stop the script
"""

class ClipboardTokenMonitor:
    def __init__(self, tokens_file="tokens.txt", poll_interval=0.5):
        self.tokens_file = Path(tokens_file)
        self.poll_interval = poll_interval
        self.last_clipboard = ""
        self.added_tokens = set()
        self.token_pattern = re.compile(r'^[A-Za-z0-9]{32,44}$')
        self.invalid_chars = re.compile(r'[0OIl]')  # Invalid base58 chars
        self.error_count = 0
        self.max_consecutive_errors = 5
        
    def is_valid_token(self, content):
        """Validate if content looks like a Solana token address"""
        if not content or not isinstance(content, str):
            return False
            
        content = content.strip()
        
        # Check basic pattern
        if not self.token_pattern.match(content):
            return False
            
        # Check for invalid base58 characters
        if self.invalid_chars.search(content):
            return False
            
        return True
    
    def read_existing_tokens(self):
        """Read existing tokens from file"""
        if not self.tokens_file.exists():
            return set()
            
        try:
            with open(self.tokens_file, 'r') as f:
                tokens = set()
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#'):
                        tokens.add(line)
                return tokens
        except Exception as e:
            print(f"❌ Error reading tokens file: {e}")
            return set()
    
    def append_token(self, token):
        """Append token to file"""
        try:
            with open(self.tokens_file, 'a') as f:
                f.write(f"{token}\n")
            return True
        except Exception as e:
            print(f"❌ Error writing to file: {e}")
            return False
    
    def process_clipboard(self):
        """Process current clipboard content"""
        try:
            clipboard_content = pyperclip.paste()
            # Handle None clipboard content (empty clipboard)
            if clipboard_content is None:
                self.error_count = 0  # Reset error count on successful read
                return
            
            current_clipboard = clipboard_content.strip()
            self.error_count = 0  # Reset error count on successful read
            
        except Exception as e:
            self.error_count += 1
            # Only print error message for first few errors to avoid spam
            if self.error_count <= 3:
                print(f"❌ Error reading clipboard: {e}")
            elif self.error_count == 4:
                print("❌ Suppressing further clipboard errors...")
            
            # If too many consecutive errors, suggest troubleshooting
            if self.error_count >= self.max_consecutive_errors:
                print("\n⚠️  Too many clipboard errors. This might be a permissions issue.")
                print("💡 On macOS: System Preferences > Security & Privacy > Privacy > Accessibility")
                print("   Grant permission to Terminal or your Python environment.")
                print("\nContinuing to monitor...\n")
                self.error_count = 0  # Reset to avoid repeated messages
            return
            
        # Skip if unchanged or empty
        if not current_clipboard or current_clipboard == self.last_clipboard:
            return
            
        self.last_clipboard = current_clipboard
        
        # Validate token format
        if not self.is_valid_token(current_clipboard):
            return
            
        token = current_clipboard.strip()
        
        # Skip if already added this session
        if token in self.added_tokens:
            return
            
        # Check if token exists in file
        existing_tokens = self.read_existing_tokens()
        if token in existing_tokens:
            print(f"📋 Token already exists: {token}")
            self.added_tokens.add(token)  # Mark as seen
            return
            
        # Add new token
        if self.append_token(token):
            self.added_tokens.add(token)
            print(f"✅ Added token: {token}")
            print(f"📊 Session total: {len(self.added_tokens)} tokens")
    
    def start_monitoring(self):
        """Start the clipboard monitoring loop"""
        print("🚀 Python Clipboard Token Monitor Started!")
        print(f"📁 Adding tokens to: {self.tokens_file.absolute()}")
        print("📋 Copy token addresses to clipboard - they'll be auto-added!")
        print("⏹️  Press Ctrl+C to stop\n")
        
        # Show existing token count
        existing_count = len(self.read_existing_tokens())
        print(f"📊 Found {existing_count} existing tokens in file\n")
        
        try:
            while True:
                self.process_clipboard()
                time.sleep(self.poll_interval)
                
        except KeyboardInterrupt:
            print(f"\n\n🛑 Stopping clipboard monitor...")
            print(f"✅ Session complete! Added {len(self.added_tokens)} new tokens.")
            sys.exit(0)
        except Exception as e:
            print(f"\n❌ Unexpected error: {e}")
            sys.exit(1)

def main():
    # Handle help
    if "--help" in sys.argv or "-h" in sys.argv:
        print("Python Clipboard Token Monitor")
        print("")
        print("Usage: python clipboard_to_tokens.py")
        print("")
        print("Features:")
        print("- 🔄 Real-time clipboard monitoring (0.5s intervals)")
        print("- 🎯 Smart Solana token validation")
        print("- 🚫 Automatic duplicate prevention")
        print("- 📊 Session statistics")
        print("- ⚡ Much faster than JavaScript version!")
        print("")
        print("Requirements:")
        print("- pip install pyperclip")
        print("")
        print("Press Ctrl+C to stop the script.")
        return
    
    # Check if pyperclip is available
    try:
        import pyperclip
        # Test clipboard access
        pyperclip.paste()
    except Exception as e:
        print("❌ Clipboard access error!")
        print("💡 On macOS, you might need to grant Terminal clipboard access in System Preferences > Security & Privacy > Privacy > Accessibility")
        print(f"Error details: {e}")
        return
    
    # Start monitoring
    monitor = ClipboardTokenMonitor()
    monitor.start_monitoring()

if __name__ == "__main__":
    main()


